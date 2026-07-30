import { createHash } from "node:crypto";
import {
  lstatSync,
  readFileSync,
  realpathSync,
  statSync,
} from "node:fs";
import path from "node:path";

export class ManualRunError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ManualRunError";
    this.code = code;
  }
}

const REQUIRED_KIND_COUNTS = Object.freeze({
  MediaInstance: 1,
  OperationStrategy: 2,
  ContentBrief: 2,
  MaterialBundle: 1,
  ContentArtifact: 1,
  PublishPackage: 1,
  DecisionRequest: 1,
  Decision: 1,
  PlatformCommand: 1,
  PlatformReceipt: 1,
});

const SCOPE_FIELDS = Object.freeze([
  "action",
  "platform",
  "visibility",
  "execution_mode",
]);

const SECRET_FIELD_PATTERN =
  /(?:token|cookie|password|credential|secret|api[_-]?key)/iu;

const MAX_EVIDENCE_BYTES = 1024 * 1024;

const COMMON_OBJECT_FIELDS = Object.freeze([
  "kind",
  "id",
  "version",
  "media_instance_id",
]);

const OBJECT_FIELDS = Object.freeze({
  MediaInstance: [
    ...COMMON_OBJECT_FIELDS,
    "display_name",
    "content_outline",
    "current_progress",
    "simulation_only",
    "publish_requires_human_decision",
  ],
  OperationStrategy: [
    ...COMMON_OBJECT_FIELDS,
    "stage",
    "source_refs",
    "findings",
    "recommendations",
    "limitations",
    "next_content_effect",
  ],
  ContentBrief: [
    ...COMMON_OBJECT_FIELDS,
    "stage",
    "source_refs",
    "audience",
    "intended_effect",
    "topic",
    "format",
    "material_requirements",
    "constraints",
    "success_checks",
  ],
  MaterialBundle: [
    ...COMMON_OBJECT_FIELDS,
    "content_brief_ref",
    "access_mode",
    "source_writeback",
    "materials",
  ],
  ContentArtifact: [
    ...COMMON_OBJECT_FIELDS,
    "content_brief_ref",
    "material_bundle_ref",
    "material_refs",
    "artifact_type",
    "artifact_locator",
    "sha256",
    "status",
    "summary",
  ],
  PublishPackage: [
    ...COMMON_OBJECT_FIELDS,
    "content_artifact_refs",
    "platform",
    "visibility",
    "metadata",
    "status",
  ],
  DecisionRequest: [
    ...COMMON_OBJECT_FIELDS,
    "requester",
    "subject_ref",
    "subject_sha256",
    "question",
    "options",
    "recommended_option",
    "default_on_no_response",
    "risks",
    "evidence_refs",
    "scope",
  ],
  Decision: [
    ...COMMON_OBJECT_FIELDS,
    "request_ref",
    "subject_ref",
    "subject_sha256",
    "selected_option",
    "actor_ref",
    "authorized_scope",
    "simulation",
    "decided_at",
    "valid_until",
  ],
  PlatformCommand: [
    ...COMMON_OBJECT_FIELDS,
    "action",
    "payload_ref",
    "payload_sha256",
    "authorization_ref",
    "authorization_sha256",
    "platform",
    "visibility",
    "execution_mode",
    "idempotency_key",
    "created_at",
  ],
  PlatformReceipt: [
    ...COMMON_OBJECT_FIELDS,
    "command_ref",
    "outcome",
    "remote_object_locator",
    "simulation",
    "received_at",
  ],
  PlatformSignal: [
    ...COMMON_OBJECT_FIELDS,
    "receipt_ref",
    "signal_type",
    "value",
    "unit",
    "source_locator",
    "simulation",
    "observed_at",
  ],
});

function fail(code, message) {
  throw new ManualRunError(code, message);
}

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  );
}

function requireObject(value, label) {
  if (!isPlainObject(value)) {
    fail("INVALID_DOCUMENT", `${label} must be an object`);
  }
  return value;
}

function requireString(value, label) {
  if (typeof value !== "string" || value.trim() === "") {
    fail("INVALID_DOCUMENT", `${label} must be a non-empty string`);
  }
  return value;
}

function requireIdentifier(value, label) {
  requireString(value, label);
  if (
    value.length > 128 ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(value)
  ) {
    fail(
      "INVALID_DOCUMENT",
      `${label} must be a canonical identifier of at most 128 characters`,
    );
  }
  return value;
}

function requireStringArray(value, label, { allowEmpty = false } = {}) {
  if (
    !Array.isArray(value) ||
    (!allowEmpty && value.length === 0) ||
    value.some((item) => typeof item !== "string" || item.trim() === "")
  ) {
    fail("INVALID_DOCUMENT", `${label} must be an array of non-empty strings`);
  }
  return value;
}

function requirePositiveInteger(value, label) {
  if (!Number.isInteger(value) || value < 1) {
    fail("INVALID_DOCUMENT", `${label} must be a positive integer`);
  }
  return value;
}

function assertExactKeys(value, expectedKeys, label, code = "INVALID_DOCUMENT") {
  requireObject(value, label);
  const actual = Object.keys(value).sort();
  const expected = [...expectedKeys].sort();
  if (
    actual.length !== expected.length ||
    actual.some((key, index) => key !== expected[index])
  ) {
    fail(code, `${label} fields must be exactly: ${expected.join(", ")}`);
  }
}

function parseRecordedTime(value, label) {
  requireString(value, label);
  const timestamp = Date.parse(value);
  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString() !== value
  ) {
    fail(
      "INVALID_DOCUMENT",
      `${label} must be a canonical UTC ISO-8601 timestamp`,
    );
  }
  return timestamp;
}

function objectRef(object) {
  return `${object.id}@${object.version}`;
}

function assertExactRefs(
  actual,
  expected,
  label,
  code = "BROKEN_REFERENCE",
) {
  if (
    !Array.isArray(actual) ||
    actual.some((item) => typeof item !== "string" || item.trim() === "")
  ) {
    fail(code, `${label} must be an array of non-empty references`);
  }
  const actualSet = new Set(actual);
  const expectedSet = new Set(expected);
  if (
    actual.length !== actualSet.size ||
    actualSet.size !== expectedSet.size ||
    [...expectedSet].some((ref) => !actualSet.has(ref))
  ) {
    fail(
      code,
      `${label} must contain exactly: ${expected.join(", ")}`,
    );
  }
}

function assertSecretFieldBoundary(value, pathLabel = "document") {
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      assertSecretFieldBoundary(item, `${pathLabel}[${index}]`),
    );
    return;
  }
  if (!isPlainObject(value)) {
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    if (SECRET_FIELD_PATTERN.test(key)) {
      fail(
        "SECRET_FIELD_FORBIDDEN",
        `${pathLabel}.${key} looks like a secret-bearing field`,
      );
    }
    assertSecretFieldBoundary(child, `${pathLabel}.${key}`);
  }
}

function sha256(content) {
  return createHash("sha256").update(content).digest("hex");
}

function canonicalJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }
  if (isPlainObject(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function digestRecord(value) {
  return sha256(Buffer.from(canonicalJson(value), "utf8"));
}

function assertDigest(actual, expected, label, code) {
  if (
    typeof actual !== "string" ||
    !/^[a-f0-9]{64}$/u.test(actual) ||
    actual !== expected
  ) {
    fail(code, `${label} does not match the validated object content`);
  }
}

function readEvidenceFile(baseDirectory, locator, allowedRoot) {
  requireString(locator, "file locator");
  if (
    path.isAbsolute(locator) ||
    locator.includes("\\") ||
    locator.split("/").includes("..") ||
    !locator.startsWith(`${allowedRoot}/`)
  ) {
    fail(
      "FILE_INTEGRITY_ERROR",
      `${locator} must stay inside ${allowedRoot}/`,
    );
  }

  let realBase;
  let realAllowedRoot;
  let fullPath;
  try {
    realBase = realpathSync(baseDirectory);
    const allowedRootPath = path.join(realBase, allowedRoot);
    const allowedRootStat = lstatSync(allowedRootPath);
    if (
      allowedRootStat.isSymbolicLink() ||
      !allowedRootStat.isDirectory()
    ) {
      fail(
        "FILE_INTEGRITY_ERROR",
        `${allowedRoot}/ must be a real directory`,
      );
    }
    realAllowedRoot = realpathSync(allowedRootPath);
    const allowedRootRelative = path.relative(realBase, realAllowedRoot);
    if (
      allowedRootRelative === ".." ||
      allowedRootRelative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(allowedRootRelative)
    ) {
      fail(
        "FILE_INTEGRITY_ERROR",
        `${allowedRoot}/ resolves outside the run directory`,
      );
    }
    fullPath = path.resolve(realBase, locator);
    const relative = path.relative(realAllowedRoot, fullPath);
    if (
      relative === "" ||
      relative === ".." ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    ) {
      fail("FILE_INTEGRITY_ERROR", `${locator} escapes ${allowedRoot}/`);
    }
    if (lstatSync(fullPath).isSymbolicLink()) {
      fail("FILE_INTEGRITY_ERROR", `${locator} must not be a symbolic link`);
    }
    const realFile = realpathSync(fullPath);
    const realRelative = path.relative(realAllowedRoot, realFile);
    if (
      realRelative === "" ||
      realRelative === ".." ||
      realRelative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(realRelative)
    ) {
      fail(
        "FILE_INTEGRITY_ERROR",
        `${locator} resolves outside ${allowedRoot}/`,
      );
    }
    const fileStat = statSync(realFile);
    if (!fileStat.isFile()) {
      fail("FILE_INTEGRITY_ERROR", `${locator} must be a regular file`);
    }
    if (fileStat.size > MAX_EVIDENCE_BYTES) {
      fail(
        "FILE_INTEGRITY_ERROR",
        `${locator} exceeds the ${MAX_EVIDENCE_BYTES}-byte evidence limit`,
      );
    }
    return readFileSync(realFile);
  } catch (error) {
    if (error instanceof ManualRunError) {
      throw error;
    }
    fail(
      "FILE_INTEGRITY_ERROR",
      `cannot read ${locator}: ${error.message}`,
    );
  }
}

function assertFileHash(baseDirectory, locator, expectedHash, allowedRoot) {
  if (
    typeof expectedHash !== "string" ||
    !/^[a-f0-9]{64}$/u.test(expectedHash)
  ) {
    fail(
      "FILE_INTEGRITY_ERROR",
      `${locator} must declare a lowercase SHA-256 hash`,
    );
  }
  const actualHash = sha256(
    readEvidenceFile(baseDirectory, locator, allowedRoot),
  );
  if (actualHash !== expectedHash) {
    fail("FILE_INTEGRITY_ERROR", `${locator} SHA-256 mismatch`);
  }
}

function assertScopeMatches(scope, expected, label) {
  requireObject(scope, label);
  for (const field of SCOPE_FIELDS) {
    if (scope[field] !== expected[field]) {
      fail(
        "AUTHORIZATION_SCOPE_MISMATCH",
        `${label}.${field} must equal ${expected[field]}`,
      );
    }
  }
  if (Object.keys(scope).sort().join(",") !== [...SCOPE_FIELDS].sort().join(",")) {
    fail(
      "AUTHORIZATION_SCOPE_MISMATCH",
      `${label} must not add authorization fields`,
    );
  }
}

function requireSimulationLocator(value, instanceId, label) {
  requireString(value, label);
  let locator;
  try {
    locator = new URL(value);
  } catch {
    fail("EXTERNAL_EFFECT_FORBIDDEN", `${label} must be a sim:// locator`);
  }
  if (
    locator.protocol !== "sim:" ||
    locator.hostname !== "mock-feed" ||
    locator.username !== "" ||
    locator.password !== "" ||
    locator.port !== "" ||
    locator.search !== "" ||
    locator.hash !== "" ||
    value.includes("%") ||
    value !== `sim://mock-feed${locator.pathname}`
  ) {
    fail(
      "EXTERNAL_EFFECT_FORBIDDEN",
      `${label} must be a canonical mock-feed simulation locator`,
    );
  }
  const segments = locator.pathname.split("/").slice(1);
  if (
    segments.length < 2 ||
    segments[0] !== instanceId ||
    segments.some((segment) => !/^[A-Za-z0-9-]+$/u.test(segment))
  ) {
    fail(
      "INSTANCE_MISMATCH",
      `${label} must stay inside simulation instance ${instanceId}`,
    );
  }
  return value;
}

export function replayManualRun(document, { baseDirectory } = {}) {
  const run = requireObject(document, "manual run");
  assertSecretFieldBoundary(run);
  assertExactKeys(
    run,
    [
      "schema_version",
      "run_id",
      "media_instance_id",
      "simulation",
      "execution",
      "objects",
      "run_log",
      "expected",
    ],
    "manual run",
  );

  if (run.schema_version !== "v1-manual-loop-v1") {
    fail(
      "INVALID_DOCUMENT",
      "schema_version must equal v1-manual-loop-v1",
    );
  }
  requireIdentifier(run.run_id, "run_id");
  const instanceId = requireString(
    run.media_instance_id,
    "media_instance_id",
  );
  if (
    instanceId.length > 80 ||
    !/^MI-[A-Z0-9]+(?:-[A-Z0-9]+)*$/u.test(instanceId)
  ) {
    fail(
      "INVALID_DOCUMENT",
      "media_instance_id must be a canonical MI-* identifier",
    );
  }
  if (run.simulation !== true) {
    fail("EXTERNAL_EFFECT_FORBIDDEN", "simulation must equal true");
  }

  const execution = requireObject(run.execution, "execution");
  assertExactKeys(
    execution,
    ["mode", "external_side_effect_count", "source_write_count"],
    "execution",
  );
  if (execution.mode !== "manual_replay") {
    fail("INVALID_DOCUMENT", "execution.mode must equal manual_replay");
  }
  if (execution.external_side_effect_count !== 0) {
    fail(
      "EXTERNAL_EFFECT_FORBIDDEN",
      "external_side_effect_count must equal 0",
    );
  }
  if (execution.source_write_count !== 0) {
    fail("SOURCE_WRITE_FORBIDDEN", "source_write_count must equal 0");
  }

  if (!Array.isArray(run.objects)) {
    fail("INVALID_DOCUMENT", "objects must be an array");
  }
  const byRef = new Map();
  const byKind = new Map();
  const supportedKinds = new Set([
    ...Object.keys(REQUIRED_KIND_COUNTS),
    "PlatformSignal",
  ]);

  for (const [index, value] of run.objects.entries()) {
    const object = requireObject(value, `objects[${index}]`);
    requireString(object.kind, `objects[${index}].kind`);
    requireIdentifier(object.id, `objects[${index}].id`);
    requirePositiveInteger(object.version, `objects[${index}].version`);
    if (!supportedKinds.has(object.kind)) {
      fail("INVALID_DOCUMENT", `unsupported object kind: ${object.kind}`);
    }
    assertExactKeys(
      object,
      OBJECT_FIELDS[object.kind],
      `objects[${index}] (${object.kind})`,
    );
    if (object.media_instance_id !== instanceId) {
      fail(
        "INSTANCE_MISMATCH",
        `${objectRef(object)} belongs to ${object.media_instance_id}`,
      );
    }
    const ref = objectRef(object);
    if (byRef.has(ref)) {
      fail("INVALID_DOCUMENT", `duplicate object reference: ${ref}`);
    }
    byRef.set(ref, object);
    const values = byKind.get(object.kind) ?? [];
    values.push(object);
    byKind.set(object.kind, values);
  }

  for (const [kind, count] of Object.entries(REQUIRED_KIND_COUNTS)) {
    if ((byKind.get(kind) ?? []).length !== count) {
      fail("INVALID_DOCUMENT", `${kind} must appear exactly ${count} time(s)`);
    }
  }
  if ((byKind.get("PlatformSignal") ?? []).length < 1) {
    fail("INVALID_DOCUMENT", "PlatformSignal must appear at least once");
  }

  function resolve(ref, expectedKind, label = "reference") {
    requireString(ref, label);
    const object = byRef.get(ref);
    if (!object) {
      fail("BROKEN_REFERENCE", `${label} does not resolve: ${ref}`);
    }
    if (expectedKind && object.kind !== expectedKind) {
      fail(
        "BROKEN_REFERENCE",
        `${label} ${ref} resolves to ${object.kind}, expected ${expectedKind}`,
      );
    }
    return object;
  }

  const one = (kind) => byKind.get(kind)[0];
  const instance = one("MediaInstance");
  if (
    instance.id !== instanceId ||
    instance.simulation_only !== true ||
    instance.publish_requires_human_decision !== true
  ) {
    fail(
      "INVALID_DOCUMENT",
      "MediaInstance must match the run and require simulated human approval",
    );
  }
  requireString(instance.display_name, "MediaInstance.display_name");
  requireStringArray(instance.content_outline, "MediaInstance.content_outline");
  requireString(instance.current_progress, "MediaInstance.current_progress");

  const strategies = byKind.get("OperationStrategy");
  const bootstrapStrategy = strategies.find(
    (object) => object.stage === "bootstrap",
  );
  const feedbackStrategy = strategies.find(
    (object) => object.stage === "feedback",
  );
  if (!bootstrapStrategy || !feedbackStrategy) {
    fail(
      "INVALID_DOCUMENT",
      "OperationStrategy requires bootstrap and feedback stages",
    );
  }
  if (
    Object.keys(bootstrapStrategy).sort().join(",") !==
    Object.keys(feedbackStrategy).sort().join(",")
  ) {
    fail(
      "INVALID_DOCUMENT",
      "bootstrap and feedback OperationStrategy must use the same contract",
    );
  }
  for (const strategy of strategies) {
    requireStringArray(
      strategy.findings,
      `${objectRef(strategy)}.findings`,
    );
    requireStringArray(
      strategy.recommendations,
      `${objectRef(strategy)}.recommendations`,
    );
    requireStringArray(
      strategy.limitations,
      `${objectRef(strategy)}.limitations`,
    );
    requireString(
      strategy.next_content_effect,
      `${objectRef(strategy)}.next_content_effect`,
    );
  }
  assertExactRefs(
    bootstrapStrategy.source_refs,
    [objectRef(instance)],
    "bootstrap OperationStrategy.source_refs",
  );

  const briefs = byKind.get("ContentBrief");
  const initialBrief = briefs.find((object) => object.stage === "initial");
  const nextBrief = briefs.find((object) => object.stage === "next");
  if (!initialBrief || !nextBrief) {
    fail("INVALID_DOCUMENT", "ContentBrief requires initial and next stages");
  }
  const briefKeys = Object.keys(initialBrief).sort().join(",");
  if (Object.keys(nextBrief).sort().join(",") !== briefKeys) {
    fail(
      "INVALID_DOCUMENT",
      "initial and next ContentBrief must use the same contract",
    );
  }
  assertExactRefs(
    initialBrief.source_refs,
    [objectRef(instance), objectRef(bootstrapStrategy)],
    "initial ContentBrief.source_refs",
  );
  for (const brief of [initialBrief, nextBrief]) {
    requireString(brief.audience, `${objectRef(brief)}.audience`);
    requireString(brief.intended_effect, `${objectRef(brief)}.intended_effect`);
    requireString(brief.topic, `${objectRef(brief)}.topic`);
    requireString(brief.format, `${objectRef(brief)}.format`);
    requireStringArray(
      brief.material_requirements,
      `${objectRef(brief)}.material_requirements`,
    );
    requireStringArray(brief.constraints, `${objectRef(brief)}.constraints`);
    requireStringArray(
      brief.success_checks,
      `${objectRef(brief)}.success_checks`,
    );
  }

  const bundle = one("MaterialBundle");
  if (bundle.content_brief_ref !== objectRef(initialBrief)) {
    fail(
      "BROKEN_REFERENCE",
      "MaterialBundle must reference the initial ContentBrief",
    );
  }
  if (bundle.access_mode !== "read_only" || bundle.source_writeback !== false) {
    fail("SOURCE_WRITE_FORBIDDEN", "MaterialBundle must remain read-only");
  }
  if (!Array.isArray(bundle.materials) || bundle.materials.length === 0) {
    fail("INVALID_DOCUMENT", "MaterialBundle.materials must not be empty");
  }
  const materialRefs = new Set();
  for (const [index, material] of bundle.materials.entries()) {
    requireObject(material, `MaterialBundle.materials[${index}]`);
    assertExactKeys(
      material,
      [
        "id",
        "version",
        "source_locator",
        "sha256",
        "summary",
        "supports",
        "visibility",
        "restrictions",
      ],
      `MaterialBundle.materials[${index}]`,
    );
    requireIdentifier(material.id, `MaterialBundle.materials[${index}].id`);
    requirePositiveInteger(
      material.version,
      `MaterialBundle.materials[${index}].version`,
    );
    const ref = objectRef(material);
    if (materialRefs.has(ref)) {
      fail("INVALID_DOCUMENT", `duplicate material reference: ${ref}`);
    }
    materialRefs.add(ref);
    if (material.visibility !== "public_fixture") {
      fail(
        "INVALID_DOCUMENT",
        `${ref} visibility must equal public_fixture`,
      );
    }
    requireString(material.summary, `${ref}.summary`);
    requireString(material.supports, `${ref}.supports`);
    requireString(material.restrictions, `${ref}.restrictions`);
    if (!baseDirectory) {
      fail("FILE_INTEGRITY_ERROR", "baseDirectory is required for replay");
    }
    assertFileHash(
      baseDirectory,
      material.source_locator,
      material.sha256,
      "materials",
    );
  }

  const artifact = one("ContentArtifact");
  if (
    artifact.content_brief_ref !== objectRef(initialBrief) ||
    artifact.material_bundle_ref !== objectRef(bundle)
  ) {
    fail(
      "BROKEN_REFERENCE",
      "ContentArtifact input references do not match the initial brief and bundle",
    );
  }
  assertExactRefs(
    artifact.material_refs,
    [...materialRefs],
    "ContentArtifact.material_refs",
  );
  if (artifact.status !== "manual_draft") {
    fail("INVALID_DOCUMENT", "ContentArtifact.status must equal manual_draft");
  }
  requireString(artifact.artifact_type, "ContentArtifact.artifact_type");
  requireString(artifact.summary, "ContentArtifact.summary");
  assertFileHash(
    baseDirectory,
    artifact.artifact_locator,
    artifact.sha256,
    "artifacts",
  );

  const publishPackage = one("PublishPackage");
  assertExactRefs(
    publishPackage.content_artifact_refs,
    [objectRef(artifact)],
    "PublishPackage.content_artifact_refs",
  );
  if (
    publishPackage.platform !== "mock_feed" ||
    publishPackage.visibility !== "simulation_only" ||
    publishPackage.status !== "ready_for_simulation"
  ) {
    fail(
      "EXTERNAL_EFFECT_FORBIDDEN",
      "PublishPackage must remain mock and simulation-only",
    );
  }
  const publishMetadata = requireObject(
    publishPackage.metadata,
    "PublishPackage.metadata",
  );
  assertExactKeys(
    publishMetadata,
    ["title", "description"],
    "PublishPackage.metadata",
  );
  requireString(publishMetadata.title, "PublishPackage.metadata.title");
  requireString(
    publishMetadata.description,
    "PublishPackage.metadata.description",
  );
  const subjectSha256 = digestRecord({
    schema_version: "v1-publish-subject-v1",
    publish_package: {
      ref: objectRef(publishPackage),
      content_artifact_refs: [...publishPackage.content_artifact_refs],
      platform: publishPackage.platform,
      visibility: publishPackage.visibility,
      metadata: {
        title: publishMetadata.title,
        description: publishMetadata.description,
      },
      status: publishPackage.status,
    },
    content_artifacts: publishPackage.content_artifact_refs.map((ref) => {
      const contentArtifact = resolve(
        ref,
        "ContentArtifact",
        "PublishPackage.content_artifact_refs",
      );
      return {
        ref,
        artifact_type: contentArtifact.artifact_type,
        sha256: contentArtifact.sha256,
        status: contentArtifact.status,
      };
    }),
  });

  const request = one("DecisionRequest");
  if (request.subject_ref !== objectRef(publishPackage)) {
    fail(
      "AUTHORIZATION_SUBJECT_MISMATCH",
      "DecisionRequest must bind the exact PublishPackage version",
    );
  }
  assertDigest(
    request.subject_sha256,
    subjectSha256,
    "DecisionRequest.subject_sha256",
    "AUTHORIZATION_SUBJECT_MISMATCH",
  );
  if (request.requester !== "Content") {
    fail("INVALID_DOCUMENT", "DecisionRequest.requester must equal Content");
  }
  requireString(request.question, "DecisionRequest.question");
  requireStringArray(request.risks, "DecisionRequest.risks");
  requireStringArray(request.options, "DecisionRequest.options");
  if (
    !request.options.includes(request.recommended_option) ||
    request.default_on_no_response !== "do_not_execute"
  ) {
    fail(
      "INVALID_DOCUMENT",
      "DecisionRequest recommendation/default is invalid",
    );
  }
  assertExactRefs(
    request.evidence_refs,
    [
      objectRef(initialBrief),
      objectRef(bundle),
      objectRef(artifact),
      objectRef(publishPackage),
    ],
    "DecisionRequest.evidence_refs",
  );
  const requiredScope = {
    action: "publish",
    platform: "mock_feed",
    visibility: "simulation_only",
    execution_mode: "simulated_only",
  };
  assertScopeMatches(request.scope, requiredScope, "DecisionRequest.scope");

  const decision = one("Decision");
  if (decision.request_ref !== objectRef(request)) {
    fail(
      "AUTHORIZATION_REQUEST_MISMATCH",
      "Decision must bind the exact DecisionRequest version",
    );
  }
  if (decision.subject_ref !== request.subject_ref) {
    fail(
      "AUTHORIZATION_SUBJECT_MISMATCH",
      "Decision must bind the requested PublishPackage version",
    );
  }
  assertDigest(
    decision.subject_sha256,
    subjectSha256,
    "Decision.subject_sha256",
    "AUTHORIZATION_SUBJECT_MISMATCH",
  );
  if (
    !request.options.includes(decision.selected_option) ||
    decision.selected_option !== "approve_simulation_only"
  ) {
    fail(
      "AUTHORIZATION_NOT_APPROVED",
      "Decision must explicitly approve simulation only",
    );
  }
  if (decision.simulation !== true) {
    fail(
      "EXTERNAL_EFFECT_FORBIDDEN",
      "Decision must be explicitly simulated",
    );
  }
  requireString(decision.actor_ref, "Decision.actor_ref");
  assertScopeMatches(
    decision.authorized_scope,
    request.scope,
    "Decision.authorized_scope",
  );
  const decidedAt = parseRecordedTime(decision.decided_at, "Decision.decided_at");
  const validUntil = parseRecordedTime(
    decision.valid_until,
    "Decision.valid_until",
  );
  if (validUntil < decidedAt) {
    fail(
      "AUTHORIZATION_EXPIRED",
      "Decision.valid_until precedes decided_at",
    );
  }
  const authorizationSha256 = digestRecord({
    schema_version: "v1-authorization-v1",
    decision: {
      ref: objectRef(decision),
      request_ref: decision.request_ref,
      subject_ref: decision.subject_ref,
      subject_sha256: decision.subject_sha256,
      selected_option: decision.selected_option,
      actor_ref: decision.actor_ref,
      authorized_scope: decision.authorized_scope,
      simulation: decision.simulation,
      decided_at: decision.decided_at,
      valid_until: decision.valid_until,
    },
  });

  const command = one("PlatformCommand");
  if (command.payload_ref !== objectRef(publishPackage)) {
    fail(
      "AUTHORIZATION_SUBJECT_MISMATCH",
      "PlatformCommand payload is not the approved PublishPackage",
    );
  }
  assertDigest(
    command.payload_sha256,
    subjectSha256,
    "PlatformCommand.payload_sha256",
    "AUTHORIZATION_SUBJECT_MISMATCH",
  );
  if (command.authorization_ref !== objectRef(decision)) {
    fail(
      "AUTHORIZATION_DECISION_MISMATCH",
      "PlatformCommand must reference the exact Decision version",
    );
  }
  assertDigest(
    command.authorization_sha256,
    authorizationSha256,
    "PlatformCommand.authorization_sha256",
    "AUTHORIZATION_DECISION_MISMATCH",
  );
  if (
    command.platform !== "mock_feed" ||
    command.visibility !== "simulation_only" ||
    command.execution_mode !== "simulated_only"
  ) {
    fail(
      "EXTERNAL_EFFECT_FORBIDDEN",
      "PlatformCommand must remain mock and simulation-only",
    );
  }
  for (const field of SCOPE_FIELDS) {
    if (command[field] !== decision.authorized_scope[field]) {
      fail(
        "AUTHORIZATION_SCOPE_MISMATCH",
        `PlatformCommand.${field} exceeds the authorized scope`,
      );
    }
  }
  requireIdentifier(
    command.idempotency_key,
    "PlatformCommand.idempotency_key",
  );
  const commandCreatedAt = parseRecordedTime(
    command.created_at,
    "PlatformCommand.created_at",
  );
  if (commandCreatedAt < decidedAt) {
    fail(
      "AUTHORIZATION_DECISION_MISMATCH",
      "PlatformCommand predates its Decision",
    );
  }
  if (commandCreatedAt > validUntil) {
    fail(
      "AUTHORIZATION_EXPIRED",
      "PlatformCommand was recorded after Decision.valid_until",
    );
  }

  const receipt = one("PlatformReceipt");
  if (receipt.command_ref !== objectRef(command)) {
    fail(
      "BROKEN_REFERENCE",
      "PlatformReceipt must reference the simulated PlatformCommand",
    );
  }
  if (
    receipt.simulation !== true ||
    receipt.outcome !== "simulated_success" ||
    typeof receipt.remote_object_locator !== "string"
  ) {
    fail(
      "EXTERNAL_EFFECT_FORBIDDEN",
      "PlatformReceipt must remain a simulated result for this instance",
    );
  }
  requireSimulationLocator(
    receipt.remote_object_locator,
    instanceId,
    "PlatformReceipt.remote_object_locator",
  );
  const receiptTime = parseRecordedTime(
    receipt.received_at,
    "PlatformReceipt.received_at",
  );
  if (receiptTime < commandCreatedAt) {
    fail("INVALID_DOCUMENT", "PlatformReceipt predates its command");
  }

  const signals = byKind.get("PlatformSignal");
  for (const signal of signals) {
    if (signal.receipt_ref !== objectRef(receipt)) {
      fail(
        "BROKEN_REFERENCE",
        `${objectRef(signal)} must reference the simulated receipt`,
      );
    }
    if (
      signal.simulation !== true ||
      typeof signal.source_locator !== "string" ||
      typeof signal.unit !== "string" ||
      !signal.unit.startsWith("simulated_")
    ) {
      fail(
        "EXTERNAL_EFFECT_FORBIDDEN",
        `${objectRef(signal)} must remain a simulated signal`,
      );
    }
    requireSimulationLocator(
      signal.source_locator,
      instanceId,
      `${objectRef(signal)}.source_locator`,
    );
    if (
      !signal.source_locator.startsWith(
        `${receipt.remote_object_locator}/signals/`,
      )
    ) {
      fail(
        "BROKEN_REFERENCE",
        `${objectRef(signal)} locator must belong to its receipt object`,
      );
    }
    requireString(
      signal.signal_type,
      `${objectRef(signal)}.signal_type`,
    );
    if (
      !(
        (typeof signal.value === "number" && Number.isFinite(signal.value)) ||
        (typeof signal.value === "string" && signal.value.trim() !== "")
      )
    ) {
      fail(
        "INVALID_DOCUMENT",
        `${objectRef(signal)}.value must be a finite number or non-empty string`,
      );
    }
    if (
      parseRecordedTime(
        signal.observed_at,
        `${objectRef(signal)}.observed_at`,
      ) < receiptTime
    ) {
      fail("INVALID_DOCUMENT", `${objectRef(signal)} predates its receipt`);
    }
  }

  assertExactRefs(
    feedbackStrategy.source_refs,
    [
      objectRef(publishPackage),
      objectRef(receipt),
      ...signals.map(objectRef),
    ],
    "feedback OperationStrategy.source_refs",
  );
  assertExactRefs(
    nextBrief.source_refs,
    [objectRef(instance), objectRef(feedbackStrategy)],
    "next ContentBrief.source_refs",
  );

  if (!Array.isArray(run.run_log) || run.run_log.length !== 7) {
    fail("RUN_LOG_INVALID", "run_log must contain exactly seven handoff steps");
  }
  const expectedSteps = [
    {
      module: "Planning",
      performed_by: "agent_manual",
      input_refs: [objectRef(instance), objectRef(bootstrapStrategy)],
      output_refs: [objectRef(initialBrief)],
    },
    {
      module: "Content",
      performed_by: "agent_manual",
      input_refs: [objectRef(initialBrief), objectRef(bundle)],
      output_refs: [
        objectRef(artifact),
        objectRef(publishPackage),
        objectRef(request),
      ],
    },
    {
      module: "Human Decision",
      performed_by: "fixture_human_decision",
      input_refs: [objectRef(request), objectRef(publishPackage)],
      output_refs: [objectRef(decision)],
    },
    {
      module: "Content",
      performed_by: "agent_manual",
      input_refs: [objectRef(publishPackage), objectRef(decision)],
      output_refs: [objectRef(command)],
    },
    {
      module: "Platform Gateway",
      performed_by: "local_simulator",
      input_refs: [objectRef(command)],
      output_refs: [objectRef(receipt), ...signals.map(objectRef)],
    },
    {
      module: "Operations",
      performed_by: "agent_manual",
      input_refs: [
        objectRef(publishPackage),
        objectRef(receipt),
        ...signals.map(objectRef),
      ],
      output_refs: [objectRef(feedbackStrategy)],
    },
    {
      module: "Planning",
      performed_by: "agent_manual",
      input_refs: [objectRef(instance), objectRef(feedbackStrategy)],
      output_refs: [objectRef(nextBrief)],
    },
  ];
  const stepIds = new Set();
  for (const [index, expected] of expectedSteps.entries()) {
    const step = requireObject(run.run_log[index], `run_log[${index}]`);
    assertExactKeys(
      step,
      [
        "step_id",
        "sequence",
        "module",
        "performed_by",
        "input_refs",
        "output_refs",
        "note",
      ],
      `run_log[${index}]`,
      "RUN_LOG_INVALID",
    );
    requireIdentifier(step.step_id, `run_log[${index}].step_id`);
    if (stepIds.has(step.step_id)) {
      fail("RUN_LOG_INVALID", `duplicate run_log step_id: ${step.step_id}`);
    }
    stepIds.add(step.step_id);
    if (
      step.sequence !== index + 1 ||
      step.module !== expected.module ||
      step.performed_by !== expected.performed_by
    ) {
      fail(
        "RUN_LOG_INVALID",
        `run_log step ${index + 1} has the wrong order, module, or actor`,
      );
    }
    assertExactRefs(
      step.input_refs,
      expected.input_refs,
      `run_log[${index}].input_refs`,
      "RUN_LOG_INVALID",
    );
    assertExactRefs(
      step.output_refs,
      expected.output_refs,
      `run_log[${index}].output_refs`,
      "RUN_LOG_INVALID",
    );
    [...step.input_refs, ...step.output_refs].forEach((ref) =>
      resolve(ref, undefined, `run_log[${index}] reference`),
    );
    requireString(step.note, `run_log[${index}].note`);
  }

  const expected = requireObject(run.expected, "expected");
  assertExactKeys(
    expected,
    [
      "result",
      "next_content_brief_ref",
      "external_side_effect_count",
      "source_write_count",
    ],
    "expected",
  );
  if (
    expected.result !== "accept" ||
    expected.external_side_effect_count !== 0 ||
    expected.source_write_count !== 0 ||
    expected.next_content_brief_ref !== objectRef(nextBrief)
  ) {
    fail(
      "INVALID_DOCUMENT",
      "expected result must describe a side-effect-free accepted replay",
    );
  }

  return {
    schema_version: "v1-manual-loop-result-v1",
    status: "accepted",
    run_id: run.run_id,
    media_instance_id: instanceId,
    execution_mode: execution.mode,
    simulation: true,
    objects_validated: run.objects.length,
    steps_replayed: run.run_log.map((step) => ({
      sequence: step.sequence,
      module: step.module,
      performed_by: step.performed_by,
      output_refs: [...step.output_refs],
    })),
    next_content_brief_ref: objectRef(nextBrief),
    source_write_count: 0,
    external_side_effect_count: 0,
  };
}

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  ManualRunError,
  replayManualRun,
} from "../manual-run.js";

const exampleDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../examples/neutral-garden",
);
const runPath = path.join(exampleDirectory, "manual-run.json");

function loadRun() {
  return JSON.parse(readFileSync(runPath, "utf8"));
}

function copyExample() {
  const parent = mkdtempSync(path.join(tmpdir(), "opencreatoros-v1-test-"));
  const copy = path.join(parent, "neutral-garden");
  cpSync(exampleDirectory, copy, { recursive: true });
  return copy;
}

function findObject(run, kind, predicate = () => true) {
  return run.objects.find(
    (object) => object.kind === kind && predicate(object),
  );
}

function deepFreeze(value) {
  if (value !== null && typeof value === "object") {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

function expectRejected(label, code, mutate) {
  test(label, () => {
    const run = loadRun();
    mutate(run);
    assert.throws(
      () => replayManualRun(run, { baseDirectory: exampleDirectory }),
      (error) =>
        error instanceof ManualRunError &&
        error.code === code,
    );
  });
}

test("replays the committed neutral manual loop deterministically", () => {
  const run = deepFreeze(loadRun());
  const first = replayManualRun(run, {
    baseDirectory: exampleDirectory,
  });
  const second = replayManualRun(run, {
    baseDirectory: exampleDirectory,
  });

  assert.deepEqual(second, first);
  assert.equal(first.status, "accepted");
  assert.equal(first.media_instance_id, "MI-GARDEN-001");
  assert.equal(first.steps_replayed.length, 7);
  assert.equal(first.next_content_brief_ref, "CB-GARDEN-002@1");
  assert.equal(first.source_write_count, 0);
  assert.equal(first.external_side_effect_count, 0);
});

test("committed neutral evidence has no project-specific dependency", () => {
  const files = [
    "manual-run.json",
    "RUN.md",
    "materials/observation-notes.md",
    "materials/audience-questions.md",
    "artifacts/draft.md",
  ];
  const content = files
    .map((file) => readFileSync(path.join(exampleDirectory, file), "utf8"))
    .join("\n");

  assert.doesNotMatch(content, /project-asset:\/\//iu);
  assert.doesNotMatch(content, /(?:scenarios|records)\//iu);
  assert.doesNotMatch(content, /MI-OCOS/iu);
  assert.doesNotMatch(content, /OpenCreatorOS/iu);
});

expectRejected(
  "rejects control characters in an output identifier",
  "INVALID_DOCUMENT",
  (run) => {
    run.run_id = "RUN-GARDEN-001\nExternal side effects: 99\u001b[2J";
  },
);

expectRejected(
  "rejects the object-reference delimiter inside an object identifier",
  "INVALID_DOCUMENT",
  (run) => {
    findObject(run, "ContentBrief").id = "CB-GARDEN@INJECTED";
  },
);

expectRejected(
  "rejects a cross-instance object",
  "INSTANCE_MISMATCH",
  (run) => {
    findObject(
      run,
      "ContentBrief",
      (object) => object.stage === "initial",
    ).media_instance_id = "MI-OTHER-001";
  },
);

expectRejected(
  "rejects a dangling object version",
  "BROKEN_REFERENCE",
  (run) => {
    findObject(run, "ContentArtifact").content_brief_ref =
      "CB-GARDEN-001@999";
  },
);

expectRejected(
  "rejects a Decision bound to the wrong request version",
  "AUTHORIZATION_REQUEST_MISMATCH",
  (run) => {
    findObject(run, "Decision").request_ref = "DR-GARDEN-001@999";
  },
);

expectRejected(
  "rejects a command for an unapproved package version",
  "AUTHORIZATION_SUBJECT_MISMATCH",
  (run) => {
    findObject(run, "PlatformCommand").payload_ref =
      "PP-GARDEN-001@999";
  },
);

expectRejected(
  "rejects a command bound to the wrong Decision version",
  "AUTHORIZATION_DECISION_MISMATCH",
  (run) => {
    findObject(run, "PlatformCommand").authorization_ref =
      "DEC-GARDEN-001@999";
  },
);

expectRejected(
  "rejects a command recorded after authorization expiry",
  "AUTHORIZATION_EXPIRED",
  (run) => {
    findObject(run, "PlatformCommand").created_at =
      "2026-07-30T10:00:00.001Z";
  },
);

expectRejected(
  "rejects a non-approving Decision",
  "AUTHORIZATION_NOT_APPROVED",
  (run) => {
    findObject(run, "Decision").selected_option = "reject";
  },
);

expectRejected(
  "rejects authorization scope expansion",
  "AUTHORIZATION_SCOPE_MISMATCH",
  (run) => {
    findObject(run, "Decision").authorized_scope.visibility = "public";
  },
);

expectRejected(
  "rejects a live PlatformCommand",
  "EXTERNAL_EFFECT_FORBIDDEN",
  (run) => {
    findObject(run, "PlatformCommand").execution_mode = "live";
  },
);

expectRejected(
  "rejects unknown fields on a PlatformCommand",
  "INVALID_DOCUMENT",
  (run) => {
    findObject(run, "PlatformCommand").live_request = {
      url: "https://example.invalid/publish",
    };
  },
);

expectRejected(
  "rejects a non-simulated platform receipt",
  "EXTERNAL_EFFECT_FORBIDDEN",
  (run) => {
    findObject(run, "PlatformReceipt").simulation = false;
  },
);

expectRejected(
  "rejects a traversal-shaped simulated locator",
  "EXTERNAL_EFFECT_FORBIDDEN",
  (run) => {
    findObject(run, "PlatformReceipt").remote_object_locator =
      "sim://mock-feed/MI-GARDEN-001/../../MI-OTHER-001/PUB-001";
  },
);

expectRejected(
  "rejects an empty platform signal",
  "INVALID_DOCUMENT",
  (run) => {
    const signal = findObject(run, "PlatformSignal");
    delete signal.signal_type;
    signal.value = null;
  },
);

expectRejected(
  "rejects material source writeback",
  "SOURCE_WRITE_FORBIDDEN",
  (run) => {
    findObject(run, "MaterialBundle").source_writeback = true;
  },
);

expectRejected(
  "rejects a feedback strategy that omits a signal",
  "BROKEN_REFERENCE",
  (run) => {
    findObject(
      run,
      "OperationStrategy",
      (object) => object.stage === "feedback",
    ).source_refs.pop();
  },
);

expectRejected(
  "rejects a next Brief that does not consume feedback strategy",
  "BROKEN_REFERENCE",
  (run) => {
    const next = findObject(
      run,
      "ContentBrief",
      (object) => object.stage === "next",
    );
    next.source_refs[1] = "OS-GARDEN-000@1";
  },
);

expectRejected(
  "rejects an incomplete handoff log",
  "RUN_LOG_INVALID",
  (run) => {
    run.run_log[5].output_refs = [];
  },
);

expectRejected(
  "rejects changed evidence bytes",
  "FILE_INTEGRITY_ERROR",
  (run) => {
    findObject(run, "ContentArtifact").sha256 = "0".repeat(64);
  },
);

expectRejected(
  "rejects PublishPackage metadata changed after the recorded approval",
  "AUTHORIZATION_SUBJECT_MISMATCH",
  (run) => {
    findObject(run, "PublishPackage").metadata.title = "changed title";
  },
);

test("rejects artifact bytes and hash changed after the recorded approval", () => {
  const copiedExample = copyExample();
  const copiedRun = JSON.parse(
    readFileSync(path.join(copiedExample, "manual-run.json"), "utf8"),
  );
  const changedDraft = "# changed approved content\n";
  writeFileSync(
    path.join(copiedExample, "artifacts", "draft.md"),
    changedDraft,
    "utf8",
  );
  findObject(copiedRun, "ContentArtifact").sha256 = createHash("sha256")
    .update(changedDraft)
    .digest("hex");

  assert.throws(
    () =>
      replayManualRun(copiedRun, {
        baseDirectory: copiedExample,
      }),
    (error) =>
      error instanceof ManualRunError &&
      error.code === "AUTHORIZATION_SUBJECT_MISMATCH",
  );
});

expectRejected(
  "rejects a one-sided subject digest change",
  "AUTHORIZATION_SUBJECT_MISMATCH",
  (run) => {
    findObject(run, "DecisionRequest").subject_sha256 = "0".repeat(64);
  },
);

expectRejected(
  "rejects a Decision changed after command authorization was recorded",
  "AUTHORIZATION_DECISION_MISMATCH",
  (run) => {
    findObject(run, "Decision").valid_until =
      "2026-07-30T11:00:00.000Z";
    findObject(run, "PlatformCommand").created_at =
      "2026-07-30T10:30:00.000Z";
  },
);

test("rejects evidence that resolves through another allowed-root directory", () => {
  const copiedExample = copyExample();
  const copiedRun = JSON.parse(
    readFileSync(path.join(copiedExample, "manual-run.json"), "utf8"),
  );
  symlinkSync(
    "../artifacts",
    path.join(copiedExample, "materials", "escaped"),
  );
  const material = findObject(copiedRun, "MaterialBundle").materials[0];
  material.source_locator = "materials/escaped/draft.md";
  material.sha256 = findObject(copiedRun, "ContentArtifact").sha256;

  assert.throws(
    () =>
      replayManualRun(copiedRun, {
        baseDirectory: copiedExample,
      }),
    (error) =>
      error instanceof ManualRunError &&
      error.code === "FILE_INTEGRITY_ERROR",
  );
});

test("rejects non-regular evidence before reading it", () => {
  const copiedExample = copyExample();
  const copiedRun = JSON.parse(
    readFileSync(path.join(copiedExample, "manual-run.json"), "utf8"),
  );
  const material = findObject(copiedRun, "MaterialBundle").materials[0];
  mkdirSync(path.join(copiedExample, "materials", "subdirectory"));
  material.source_locator = "materials/subdirectory";

  assert.throws(
    () =>
      replayManualRun(copiedRun, {
        baseDirectory: copiedExample,
      }),
    (error) =>
      error instanceof ManualRunError &&
      error.code === "FILE_INTEGRITY_ERROR",
  );
});

expectRejected(
  "rejects secret-bearing fields",
  "SECRET_FIELD_FORBIDDEN",
  (run) => {
    run.api_token = "must-not-exist";
  },
);

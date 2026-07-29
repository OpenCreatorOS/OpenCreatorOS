import { createHash, randomBytes, randomUUID } from "node:crypto";

import { ConflictError, UsageError } from "./errors.js";

export const TASK_SCHEMA_VERSION = "1.0";
export const EVENT_SCHEMA_VERSION = "1.0";

export const TASK_STATUS = Object.freeze({
  WAITING_HUMAN: "WAITING_HUMAN",
  APPROVED: "APPROVED",
  REVISION_REQUESTED: "REVISION_REQUESTED",
  REJECTED: "REJECTED",
});

export const DECISION = Object.freeze({
  APPROVE: "approve",
  REVISE: "revise",
  REJECT: "reject",
});

export const TASK_ID_PATTERN = /^TASK-\d{8}-[a-f0-9]{8}$/;

const DECISION_TO_STATUS = Object.freeze({
  [DECISION.APPROVE]: TASK_STATUS.APPROVED,
  [DECISION.REVISE]: TASK_STATUS.REVISION_REQUESTED,
  [DECISION.REJECT]: TASK_STATUS.REJECTED,
});

const FIELD_LIMITS = Object.freeze({
  topic: 200,
  audience: 200,
  goal: 500,
  language: 32,
  format: 32,
  reason: 1000,
  idempotencyKey: 200,
});

const CONTROL_CHARACTER_PATTERN = /[\u0000-\u001f\u007f]/u;
const CANONICAL_UTC_TIMESTAMP_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;

function parseCanonicalUtcTimestamp(value) {
  if (
    typeof value !== "string" ||
    !CANONICAL_UTC_TIMESTAMP_PATTERN.test(value)
  ) {
    return null;
  }
  const timestamp = Date.parse(value);
  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString() !== value
  ) {
    return null;
  }
  return timestamp;
}

function currentTimestamp(now) {
  const value = now();
  if (parseCanonicalUtcTimestamp(value) === null) {
    throw new UsageError(
      "current time must be a canonical UTC ISO-8601 timestamp",
    );
  }
  return value;
}

function normalizeText(value, fieldName, { required = true, fallback } = {}) {
  if (value === undefined || value === null || value === "") {
    if (!required) {
      return fallback;
    }
    throw new UsageError(`${fieldName} is required`);
  }
  if (typeof value !== "string") {
    throw new UsageError(`${fieldName} must be a string`);
  }

  const normalized = value.normalize("NFC").trim();
  if (normalized === "") {
    if (required) {
      throw new UsageError(`${fieldName} is required`);
    }
    return fallback;
  }
  if (CONTROL_CHARACTER_PATTERN.test(normalized)) {
    throw new UsageError(`${fieldName} must not contain control characters`);
  }

  const limit = FIELD_LIMITS[fieldName];
  if (limit && [...normalized].length > limit) {
    throw new UsageError(`${fieldName} must be at most ${limit} characters`);
  }
  return normalized;
}

function utcDateStamp(isoTimestamp) {
  return isoTimestamp.slice(0, 10).replaceAll("-", "");
}

export function hashText(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function hashJson(value) {
  return hashText(JSON.stringify(value));
}

function canonicalInput(input) {
  return JSON.stringify({
    topic: input.topic,
    audience: input.audience,
    goal: input.goal,
    language: input.language,
    format: input.format,
  });
}

export function createIdFactory({
  randomTaskSuffix = () => randomBytes(4).toString("hex"),
  randomEventId = () => randomUUID(),
} = {}) {
  return {
    taskId(isoTimestamp) {
      return `TASK-${utcDateStamp(isoTimestamp)}-${randomTaskSuffix()}`;
    },
    eventId() {
      return `EVT-${randomEventId()}`;
    },
  };
}

export function normalizeContentInput(input) {
  return {
    topic: normalizeText(input.topic, "topic"),
    audience: normalizeText(input.audience, "audience", {
      required: false,
      fallback: "AI 与自动化开发者",
    }),
    goal: normalizeText(input.goal, "goal", {
      required: false,
      fallback: "验证该主题是否值得进入内容生产",
    }),
    language: normalizeText(input.language, "language", {
      required: false,
      fallback: "zh-CN",
    }),
    format: normalizeText(input.format, "format", {
      required: false,
      fallback: "video",
    }),
  };
}

export function buildContentTask(
  input,
  {
    idempotencyKey,
    now = () => new Date().toISOString(),
    ids = createIdFactory(),
  } = {},
) {
  const normalizedInput = normalizeContentInput(input);
  const createdAt = currentTimestamp(now);
  const taskId = ids.taskId(createdAt);
  const normalizedKey =
    idempotencyKey === undefined
      ? null
      : normalizeText(idempotencyKey, "idempotencyKey");

  return {
    schema_version: TASK_SCHEMA_VERSION,
    task_id: taskId,
    created_at: createdAt,
    automation_level: "A3",
    external_effect: false,
    modules: ["MOD-1", "MOD-6", "MOD-7"],
    milestone: "M0",
    request_identity: {
      idempotency_key_hash: normalizedKey ? hashText(normalizedKey) : null,
      normalized_input_hash: hashText(canonicalInput(normalizedInput)),
    },
    content: {
      ...normalizedInput,
      deliverables: [
        "research-notes",
        "evidence-manifest",
        "script-draft",
      ],
    },
    quality_gates: {
      source_list_required: true,
      reproducible_evidence_required: true,
      claim_review_required: true,
      human_approval_required: true,
    },
    decision_request: {
      recommendation: DECISION.APPROVE,
      default_without_response: "pause",
      deadline: null,
      options: [
        {
          decision: DECISION.APPROVE,
          label: "批准任务",
          effect: "允许后续研究阶段继续；当前 MVP 不执行后续工作",
        },
        {
          decision: DECISION.REVISE,
          label: "要求修改",
          effect: "记录本轮需要修改；当前 MVP 不执行重新提交",
        },
        {
          decision: DECISION.REJECT,
          label: "拒绝任务",
          effect: "关闭该内容任务",
        },
      ],
    },
  };
}

export function buildAuditEvent(
  {
    kind,
    taskId,
    actorType,
    data = {},
  },
  {
    now = () => new Date().toISOString(),
    ids = createIdFactory(),
  } = {},
) {
  return {
    schema_version: EVENT_SCHEMA_VERSION,
    event_id: ids.eventId(),
    occurred_at: currentTimestamp(now),
    kind: normalizeText(kind, "event kind"),
    actor: {
      type: normalizeText(actorType, "actor type"),
      id: actorType === "human" ? "local_user" : "opencreatoros",
      method: "cli",
    },
    entity: {
      type: "content_task",
      id: validateTaskId(taskId),
    },
    data,
  };
}

export function normalizeDecisionInput(input) {
  const decision = normalizeText(input.decision, "decision").toLowerCase();
  const resultingStatus = DECISION_TO_STATUS[decision];
  if (!resultingStatus) {
    throw new UsageError(
      `decision must be one of: ${Object.values(DECISION).join(", ")}`,
    );
  }

  const reason = normalizeText(input.reason, "reason", {
    required: false,
    fallback: "",
  });
  if (decision === DECISION.REVISE && reason === "") {
    throw new UsageError("reason is required when decision is revise");
  }

  return {
    decision,
    reason,
    resulting_status: resultingStatus,
  };
}

export function reduceTaskState(taskId, events) {
  validateTaskId(taskId);
  let status = null;
  let resolution = null;
  let decisionRequested = false;
  let previousTimestamp = null;
  const eventIds = new Set();

  for (const event of events) {
    if (event.schema_version !== EVENT_SCHEMA_VERSION) {
      throw new ConflictError(
        `event ${event.event_id || "<unknown>"} has an unsupported schema version`,
      );
    }
    if (
      typeof event.event_id !== "string" ||
      !/^EVT-.+$/u.test(event.event_id) ||
      eventIds.has(event.event_id)
    ) {
      throw new ConflictError(`task ${taskId} has an invalid or duplicate event id`);
    }
    eventIds.add(event.event_id);

    const timestamp = parseCanonicalUtcTimestamp(event.occurred_at);
    if (timestamp === null || timestamp < (previousTimestamp ?? 0)) {
      throw new ConflictError(
        `event ${event.event_id} has an invalid or out-of-order timestamp`,
      );
    }
    previousTimestamp = timestamp;

    if (
      event.entity?.type !== "content_task" ||
      event.entity?.id !== taskId
    ) {
      throw new ConflictError(
        `event ${event.event_id || "<unknown>"} belongs to a different task`,
      );
    }
    if (
      !["system", "human"].includes(event.actor?.type) ||
      event.actor?.method !== "cli"
    ) {
      throw new ConflictError(`event ${event.event_id} has an invalid actor`);
    }

    if (event.kind === "content_task.created") {
      if (status !== null) {
        throw new ConflictError(`task ${taskId} has duplicate creation events`);
      }
      if (
        event.actor.type !== "system" ||
        event.actor.id !== "opencreatoros" ||
        event.data?.to_status !== TASK_STATUS.WAITING_HUMAN ||
        event.data?.external_effect !== false ||
        !/^[a-f0-9]{64}$/.test(event.data?.task_definition_hash || "")
      ) {
        throw new ConflictError(`task ${taskId} has an invalid creation event`);
      }
      status = TASK_STATUS.WAITING_HUMAN;
      continue;
    }

    if (event.kind === "decision.requested") {
      if (
        status !== TASK_STATUS.WAITING_HUMAN ||
        decisionRequested ||
        resolution !== null ||
        event.actor.type !== "system" ||
        event.actor.id !== "opencreatoros" ||
        event.data?.status !== TASK_STATUS.WAITING_HUMAN ||
        event.data?.recommendation !== DECISION.APPROVE ||
        event.data?.default_without_response !== "pause" ||
        !/^[a-f0-9]{64}$/.test(event.data?.decision_pack_hash || "")
      ) {
        throw new ConflictError(
          `task ${taskId} has an invalid decision request event`,
        );
      }
      decisionRequested = true;
      continue;
    }

    if (event.kind === "decision.recorded") {
      if (
        status !== TASK_STATUS.WAITING_HUMAN ||
        !decisionRequested ||
        resolution !== null ||
        event.actor.type !== "human" ||
        event.actor.id !== "local_user"
      ) {
        throw new ConflictError(
          `task ${taskId} has multiple or out-of-order decisions`,
        );
      }
      let normalized;
      try {
        normalized = normalizeDecisionInput({
          decision: event.data?.decision,
          reason: event.data?.reason,
        });
      } catch (error) {
        throw new ConflictError(
          `task ${taskId} has invalid decision data: ${error.message}`,
        );
      }
      if (
        event.data?.from_status !== TASK_STATUS.WAITING_HUMAN ||
        event.data?.to_status !== normalized.resulting_status
      ) {
        throw new ConflictError(
          `task ${taskId} has an invalid decision transition`,
        );
      }
      status = normalized.resulting_status;
      resolution = {
        decided_at: event.occurred_at,
        decision: normalized.decision,
        reason: normalized.reason,
        resulting_status: normalized.resulting_status,
      };
      continue;
    }

    throw new ConflictError(
      `task ${taskId} contains unsupported event kind: ${event.kind}`,
    );
  }

  if (status === null) {
    throw new ConflictError(`task ${taskId} has no creation event`);
  }
  if (!decisionRequested) {
    throw new ConflictError(`task ${taskId} has no decision request event`);
  }
  return { status, resolution };
}

export function validateTaskId(taskId) {
  if (typeof taskId !== "string" || !TASK_ID_PATTERN.test(taskId)) {
    throw new UsageError(
      "task id must match TASK-YYYYMMDD-xxxxxxxx using lowercase hex",
    );
  }
  return taskId;
}

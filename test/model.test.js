import assert from "node:assert/strict";
import test from "node:test";

import {
  buildAuditEvent,
  buildContentTask,
  createIdFactory,
  normalizeDecisionInput,
  reduceTaskState,
  TASK_STATUS,
} from "../src/model.js";

const FIXED_TIME = "2026-07-29T08:00:00.000Z";

function deterministicIds() {
  let eventIndex = 0;
  return createIdFactory({
    randomTaskSuffix: () => "a1b2c3d4",
    randomEventId: () => `event-${eventIndex += 1}`,
  });
}

function initialEvents(task, ids = deterministicIds()) {
  return [
    buildAuditEvent(
      {
        kind: "content_task.created",
        taskId: task.task_id,
        actorType: "system",
        data: {
          to_status: TASK_STATUS.WAITING_HUMAN,
          external_effect: false,
          task_definition_hash: "a".repeat(64),
        },
      },
      { now: () => FIXED_TIME, ids },
    ),
    buildAuditEvent(
      {
        kind: "decision.requested",
        taskId: task.task_id,
        actorType: "system",
        data: {
          status: TASK_STATUS.WAITING_HUMAN,
          recommendation: "approve",
          default_without_response: "pause",
          decision_pack_hash: "b".repeat(64),
        },
      },
      { now: () => FIXED_TIME, ids },
    ),
  ];
}

test("buildContentTask creates immutable input and hashed retry identity", () => {
  const task = buildContentTask(
    { topic: "可审计的内容自动化" },
    {
      idempotencyKey: "request-1",
      now: () => FIXED_TIME,
      ids: deterministicIds(),
    },
  );

  assert.equal(task.task_id, "TASK-20260729-a1b2c3d4");
  assert.equal(task.milestone, "M0");
  assert.equal(task.external_effect, false);
  assert.equal(task.decision_request.default_without_response, "pause");
  assert.match(
    task.request_identity.idempotency_key_hash,
    /^[a-f0-9]{64}$/,
  );
  assert.equal(JSON.stringify(task).includes("request-1"), false);
});

test("buildContentTask normalizes Unicode to NFC", () => {
  const task = buildContentTask(
    { topic: "Cafe\u0301" },
    {
      now: () => FIXED_TIME,
      ids: deterministicIds(),
    },
  );
  assert.equal(task.content.topic, "Café");
});

test("optional whitespace uses documented defaults", () => {
  const task = buildContentTask(
    {
      topic: "默认字段",
      audience: "   ",
      goal: " ",
      language: "\t",
      format: " ",
    },
    {
      now: () => FIXED_TIME,
      ids: deterministicIds(),
    },
  );

  assert.equal(task.content.audience, "AI 与自动化开发者");
  assert.equal(task.content.goal, "验证该主题是否值得进入内容生产");
  assert.equal(task.content.language, "zh-CN");
  assert.equal(task.content.format, "video");
});

test("buildContentTask rejects empty, control-character, and oversized topics", () => {
  assert.throws(() => buildContentTask({ topic: "  " }), /topic is required/);
  assert.throws(
    () => buildContentTask({ topic: "fake\nheading" }),
    /control characters/,
  );
  assert.throws(
    () => buildContentTask({ topic: "x".repeat(201) }),
    /at most 200/,
  );
});

test("normalizeDecisionInput requires a reason for revision", () => {
  assert.throws(
    () => normalizeDecisionInput({ decision: "revise" }),
    /reason is required/,
  );
  assert.equal(
    normalizeDecisionInput({
      decision: "revise",
      reason: "补充证据",
    }).resulting_status,
    TASK_STATUS.REVISION_REQUESTED,
  );
});

test("reduceTaskState derives status only from ordered events", () => {
  const task = buildContentTask(
    { topic: "可审计的内容自动化" },
    {
      now: () => FIXED_TIME,
      ids: deterministicIds(),
    },
  );
  const eventIds = deterministicIds();
  const events = initialEvents(task, eventIds);
  const decision = normalizeDecisionInput({ decision: "approve" });
  events.push(
    buildAuditEvent(
      {
        kind: "decision.recorded",
        taskId: task.task_id,
        actorType: "human",
        data: {
          decision: decision.decision,
          reason: decision.reason,
          from_status: TASK_STATUS.WAITING_HUMAN,
          to_status: decision.resulting_status,
        },
      },
      { now: () => "2026-07-29T09:00:00.000Z", ids: eventIds },
    ),
  );

  const state = reduceTaskState(task.task_id, events);
  assert.equal(state.status, TASK_STATUS.APPROVED);
  assert.equal(state.resolution.decision, "approve");
});

test("reduceTaskState rejects duplicate or invalid transitions", () => {
  const task = buildContentTask(
    { topic: "可审计的内容自动化" },
    {
      now: () => FIXED_TIME,
      ids: deterministicIds(),
    },
  );
  const duplicated = [...initialEvents(task), ...initialEvents(task)];
  assert.throws(
    () => reduceTaskState(task.task_id, duplicated),
    /duplicate creation|invalid decision request|duplicate event id/,
  );
});

test("timestamps must use canonical UTC ISO-8601 form", () => {
  assert.throws(
    () =>
      buildContentTask(
        { topic: "严格时间" },
        {
          now: () => "2026-07-29 08:00:00Z",
          ids: deterministicIds(),
        },
      ),
    /canonical UTC ISO-8601/,
  );

  const task = buildContentTask(
    { topic: "严格事件时间" },
    {
      now: () => FIXED_TIME,
      ids: deterministicIds(),
    },
  );
  const events = initialEvents(task);
  events[1].occurred_at = "0";
  assert.throws(
    () => reduceTaskState(task.task_id, events),
    /invalid or out-of-order timestamp/,
  );
});

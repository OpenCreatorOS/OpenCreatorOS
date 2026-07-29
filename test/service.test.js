import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { createIdFactory } from "../src/model.js";
import { CreatorOpsService } from "../src/service.js";

async function testContext() {
  const workspace = await mkdtemp(path.join(tmpdir(), "opencreatoros-test-"));
  let taskIndex = 0;
  let eventIndex = 0;
  const ids = createIdFactory({
    randomTaskSuffix: () =>
      (taskIndex += 1).toString(16).padStart(8, "0"),
    randomEventId: () => `event-${eventIndex += 1}`,
  });
  const service = new CreatorOpsService({
    workspace,
    now: () => "2026-07-29T10:00:00.000Z",
    ids,
  });

  return { workspace, service };
}

function readEvents(eventsPath) {
  return readFileSync(eventsPath, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}

test("service atomically persists task, decision pack, and creation events", async () => {
  const { workspace, service } = await testContext();
  const result = service.createContentTask({
    topic: "从主题到人工决策",
    audience: "开发者",
  });
  const persistedTask = JSON.parse(
    readFileSync(result.paths.task_path, "utf8"),
  );
  const decisionPack = readFileSync(
    result.paths.decision_pack_path,
    "utf8",
  );
  const events = readEvents(result.paths.events_path);

  assert.equal(result.status, "WAITING_HUMAN");
  assert.equal(persistedTask.status, undefined);
  assert.match(decisionPack, /不回复时的默认行为/);
  assert.match(decisionPack, /\[审计事件\]\(\.\/events\.jsonl\)/);
  assert.match(decisionPack, /'[^']*node[^']*' '[^']*opencreatoros\.js' decide/);
  assert.ok(decisionPack.includes(`--workspace '${workspace}'`));
  assert.equal(decisionPack.includes("<data-dir>"), false);
  assert.equal(decisionPack.includes(result.paths.task_directory), false);
  assert.equal(
    readFileSync(result.paths.events_path, "utf8").includes("从主题到人工决策"),
    false,
  );
  assert.deepEqual(
    events.map((event) => event.kind),
    ["content_task.created", "decision.requested"],
  );
});

test("decision matrix produces one explicit terminal review result", async () => {
  for (const [decision, expected, reason] of [
    ["approve", "APPROVED", ""],
    ["revise", "REVISION_REQUESTED", "需要补充证据"],
    ["reject", "REJECTED", "不符合方向"],
  ]) {
    const { service } = await testContext();
    const created = service.createContentTask({
      topic: `决策 ${decision}`,
    });
    const result = service.decideContentTask(created.task.task_id, {
      decision,
      reason,
    });
    assert.equal(result.status, expected);
    assert.equal(readEvents(result.paths.events_path).length, 3);
  }
});

test("same decision is idempotent and a conflicting decision is rejected", async () => {
  const { service } = await testContext();
  const created = service.createContentTask({
    topic: "从主题到人工决策",
  });
  const input = {
    decision: "approve",
    reason: "符合当前方向",
  };

  const first = service.decideContentTask(created.task.task_id, input);
  const replay = service.decideContentTask(created.task.task_id, input);

  assert.equal(first.idempotent_replay, false);
  assert.equal(replay.idempotent_replay, true);
  assert.equal(readEvents(first.paths.events_path).length, 3);
  assert.throws(
    () =>
      service.decideContentTask(created.task.task_id, {
        decision: "reject",
      }),
    /different decision/,
  );
  assert.equal(readEvents(first.paths.events_path).length, 3);
});

test("create idempotency returns the original task and detects input conflict", async () => {
  const { service } = await testContext();
  const first = service.createContentTask(
    { topic: "幂等创建" },
    { idempotencyKey: "request-42" },
  );
  const replay = service.createContentTask(
    { topic: "幂等创建" },
    { idempotencyKey: "request-42" },
  );

  assert.equal(replay.task.task_id, first.task.task_id);
  assert.equal(replay.idempotent_replay, true);
  assert.equal(readEvents(first.paths.events_path).length, 2);
  assert.throws(
    () =>
      service.createContentTask(
        { topic: "不同输入" },
        { idempotencyKey: "request-42" },
      ),
    /different input/,
  );
});

test("service rejects traversal and corrupted event logs", async () => {
  const { service } = await testContext();
  assert.throws(
    () => service.getContentTask("../../secrets"),
    /task id must match/,
  );

  const created = service.createContentTask({ topic: "损坏检测" });
  writeFileSync(created.paths.events_path, '{"broken":true}', "utf8");
  assert.throws(
    () => service.getContentTask(created.task.task_id),
    /truncated/,
  );

  const badJson = service.createContentTask({ topic: "坏 JSON 检测" });
  writeFileSync(badJson.paths.events_path, "not-json\n", "utf8");
  assert.throws(
    () => service.getContentTask(badJson.task.task_id),
    /invalid JSON/,
  );

  const badSchema = service.createContentTask({ topic: "坏事件检测" });
  writeFileSync(
    badSchema.paths.events_path,
    `${JSON.stringify({ broken: true })}\n`,
    "utf8",
  );
  assert.throws(
    () => service.getContentTask(badSchema.task.task_id),
    /unsupported schema version/,
  );
});

test("decision pack escapes Markdown syntax from user input", async () => {
  const { service } = await testContext();
  const created = service.createContentTask({
    topic: "# fake [link](https://example.com)",
  });
  const decisionPack = readFileSync(
    created.paths.decision_pack_path,
    "utf8",
  );

  assert.match(decisionPack, /\\# fake/);
  assert.doesNotMatch(decisionPack, /\n# fake/);
});

test("workspace writes a self-protecting .gitignore", async () => {
  const { workspace, service } = await testContext();
  service.createContentTask({ topic: "私有运行目录" });

  assert.equal(
    readFileSync(path.join(workspace, ".gitignore"), "utf8"),
    [
      "# OpenCreatorOS local runtime data",
      "/.opencreatoros/",
      "",
    ].join("\n"),
  );
});

test("workspace protection preserves existing ignore rules and project files", async () => {
  const { workspace, service } = await testContext();
  const existingIgnore = "node_modules/\n.env\n";
  writeFileSync(path.join(workspace, ".gitignore"), existingIgnore, "utf8");
  writeFileSync(path.join(workspace, "README.md"), "keep me\n", "utf8");
  mkdirSync(path.join(workspace, "tasks"));
  writeFileSync(
    path.join(workspace, "tasks", "existing.txt"),
    "owned by the host project\n",
    "utf8",
  );
  writeFileSync(
    path.join(workspace, ".write.lock"),
    "owned by another tool\n",
    "utf8",
  );

  service.createContentTask({ topic: "复用现有项目目录" });

  const updatedIgnore = readFileSync(
    path.join(workspace, ".gitignore"),
    "utf8",
  );
  assert.ok(updatedIgnore.startsWith(existingIgnore));
  assert.match(updatedIgnore, /^\/\.opencreatoros\/$/m);
  assert.equal(updatedIgnore.includes("/tasks/"), false);
  assert.equal(updatedIgnore.split("\n").includes("*"), false);
  assert.equal(
    readFileSync(path.join(workspace, "README.md"), "utf8"),
    "keep me\n",
  );
  assert.equal(
    readFileSync(path.join(workspace, "tasks", "existing.txt"), "utf8"),
    "owned by the host project\n",
  );
  assert.equal(
    readFileSync(path.join(workspace, ".write.lock"), "utf8"),
    "owned by another tool\n",
  );
});

test("an equivalent existing runtime ignore rule is not duplicated", async () => {
  const { workspace, service } = await testContext();
  const existingIgnore = "node_modules/\n.opencreatoros/\n";
  writeFileSync(path.join(workspace, ".gitignore"), existingIgnore, "utf8");

  service.createContentTask({ topic: "不重复忽略规则" });

  assert.equal(
    readFileSync(path.join(workspace, ".gitignore"), "utf8"),
    existingIgnore,
  );
});

test("status on a missing workspace has no filesystem side effects", async () => {
  const parent = await mkdtemp(
    path.join(tmpdir(), "opencreatoros-read-only-"),
  );
  const workspace = path.join(parent, "missing");
  const service = new CreatorOpsService({ workspace });

  assert.throws(
    () => service.getContentTask("TASK-20260729-00000001"),
    /workspace not found/,
  );
  assert.equal(existsSync(workspace), false);
  assert.deepEqual(readdirSync(parent), []);
});

test("status on an existing workspace does not create runtime data", async () => {
  const workspace = await mkdtemp(
    path.join(tmpdir(), "opencreatoros-read-existing-"),
  );
  const service = new CreatorOpsService({ workspace });

  assert.throws(
    () => service.getContentTask("TASK-20260729-00000001"),
    /runtime directory not found/,
  );
  assert.deepEqual(readdirSync(workspace), []);
});

test("a dead-process lock is recovered without manual deletion", async () => {
  const workspace = await mkdtemp(
    path.join(tmpdir(), "opencreatoros-stale-lock-"),
  );
  mkdirSync(path.join(workspace, ".opencreatoros"));
  writeFileSync(
    path.join(workspace, ".opencreatoros", ".write.lock"),
    `${JSON.stringify({
      pid: 999_999_999,
      created_at: "2026-07-29T00:00:00.000Z",
    })}\n`,
    "utf8",
  );
  const service = new CreatorOpsService({ workspace });

  const created = service.createContentTask({ topic: "锁恢复" });
  assert.equal(created.status, "WAITING_HUMAN");
});

test("invalid candidate decision is rejected before the event log changes", async () => {
  const workspace = await mkdtemp(
    path.join(tmpdir(), "opencreatoros-clock-"),
  );
  let currentTime = "2026-07-29T10:00:00.000Z";
  const service = new CreatorOpsService({
    workspace,
    now: () => currentTime,
  });
  const created = service.createContentTask({ topic: "时钟回拨" });
  const before = readFileSync(created.paths.events_path, "utf8");

  currentTime = "2026-07-29T09:00:00.000Z";
  assert.throws(
    () =>
      service.decideContentTask(created.task.task_id, {
        decision: "approve",
      }),
    /out-of-order timestamp/,
  );
  assert.equal(readFileSync(created.paths.events_path, "utf8"), before);
});

test(
  "workspace rejects a tasks symlink that points outside",
  { skip: process.platform === "win32" },
  async () => {
    const workspace = await mkdtemp(
      path.join(tmpdir(), "opencreatoros-symlink-"),
    );
    const outside = await mkdtemp(
      path.join(tmpdir(), "opencreatoros-outside-"),
    );
    mkdirSync(path.join(workspace, ".opencreatoros"));
    symlinkSync(
      outside,
      path.join(workspace, ".opencreatoros", "tasks"),
      "dir",
    );
    const service = new CreatorOpsService({ workspace });

    assert.throws(
      () => service.createContentTask({ topic: "不得越界" }),
      /symbolic link/,
    );
    assert.deepEqual(readdirSync(outside), []);
  },
);

test("status rejects a task file whose internal id was swapped", async () => {
  const { service } = await testContext();
  const first = service.createContentTask({ topic: "任务 A" });
  const second = service.createContentTask({ topic: "任务 B" });

  writeFileSync(
    first.paths.task_path,
    readFileSync(second.paths.task_path, "utf8"),
    "utf8",
  );

  assert.throws(
    () => service.getContentTask(first.task.task_id),
    /mismatched task id/,
  );
});

test("status detects post-creation task and decision-pack tampering", async () => {
  const firstContext = await testContext();
  const first = firstContext.service.createContentTask({
    topic: "原始主题",
  });
  const task = JSON.parse(readFileSync(first.paths.task_path, "utf8"));
  task.content.topic = "事后篡改主题";
  writeFileSync(
    first.paths.task_path,
    `${JSON.stringify(task, null, 2)}\n`,
    "utf8",
  );
  assert.throws(
    () => firstContext.service.getContentTask(first.task.task_id),
    /task definition hash mismatch/,
  );

  const secondContext = await testContext();
  const second = secondContext.service.createContentTask({
    topic: "原始决策包",
  });
  writeFileSync(
    second.paths.decision_pack_path,
    "modified after creation\n",
    "utf8",
  );
  assert.throws(
    () => secondContext.service.getContentTask(second.task.task_id),
    /decision pack hash mismatch/,
  );
});

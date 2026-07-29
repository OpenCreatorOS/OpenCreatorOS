import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const cliPath = path.join(repositoryRoot, "bin", "opencreatoros.js");

function runCli(args) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd: repositoryRoot,
    encoding: "utf8",
  });
}

function runCliAsync(args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cliPath, ...args], {
      cwd: repositoryRoot,
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

test("CLI completes create, status, and decide flow", async () => {
  const workspace = await mkdtemp(path.join(tmpdir(), "opencreatoros-cli-"));
  const created = runCli([
    "create",
    "--topic",
    "CLI 闭环",
    "--idempotency-key",
    "cli-test",
    "--workspace",
    workspace,
    "--json",
  ]);

  assert.equal(created.status, 0, created.stderr);
  const createdView = JSON.parse(created.stdout);
  assert.equal(createdView.status, "WAITING_HUMAN");

  const pending = runCli([
    "status",
    createdView.task_id,
    "--workspace",
    workspace,
    "--json",
  ]);
  assert.equal(pending.status, 0, pending.stderr);
  assert.equal(JSON.parse(pending.stdout).status, "WAITING_HUMAN");

  const decided = runCli([
    "decide",
    createdView.task_id,
    "--decision",
    "approve",
    "--workspace",
    workspace,
    "--json",
  ]);
  assert.equal(decided.status, 0, decided.stderr);
  assert.equal(JSON.parse(decided.stdout).status, "APPROVED");
});

test(
  "decision-pack commands work from a different directory",
  { skip: process.platform === "win32" },
  async () => {
    const workspace = await mkdtemp(
      path.join(tmpdir(), "opencreatoros-portable-command-"),
    );
    const otherDirectory = await mkdtemp(
      path.join(tmpdir(), "opencreatoros-other-cwd-"),
    );
    const created = runCli([
      "create",
      "--topic",
      "可移植决策命令",
      "--workspace",
      workspace,
      "--json",
    ]);
    assert.equal(created.status, 0, created.stderr);
    const view = JSON.parse(created.stdout);
    const decisionPack = readFileSync(view.decision_pack_path, "utf8");
    const command = decisionPack.match(/```bash\n([^\n]+)/u)?.[1];
    assert.ok(command);

    const decided = spawnSync("/bin/sh", ["-c", command], {
      cwd: otherDirectory,
      encoding: "utf8",
    });
    assert.equal(decided.status, 0, decided.stderr);
    assert.match(decided.stdout, /APPROVED/u);
    const status = runCli([
      "status",
      view.task_id,
      "--workspace",
      workspace,
      "--json",
    ]);
    assert.equal(status.status, 0, status.stderr);
    assert.equal(JSON.parse(status.stdout).status, "APPROVED");
  },
);

test("two concurrent conflicting decisions produce one event", async () => {
  const workspace = await mkdtemp(path.join(tmpdir(), "opencreatoros-race-"));
  const created = JSON.parse(
    runCli([
      "create",
      "--topic",
      "并发决策",
      "--workspace",
      workspace,
      "--json",
    ]).stdout,
  );
  const common = [
    "decide",
    created.task_id,
    "--workspace",
    workspace,
    "--json",
  ];

  const results = await Promise.all([
    runCliAsync([...common, "--decision", "approve"]),
    runCliAsync([
      ...common,
      "--decision",
      "reject",
      "--reason",
      "冲突测试",
    ]),
  ]);

  assert.equal(results.filter((result) => result.status === 0).length, 1);
  assert.equal(results.filter((result) => result.status === 4).length, 1);
  const eventsPath = path.join(
    workspace,
    ".opencreatoros",
    "tasks",
    created.task_id,
    "events.jsonl",
  );
  assert.equal(readFileSync(eventsPath, "utf8").trim().split("\n").length, 3);
});

test("concurrent identical create requests return one task", async () => {
  const workspace = await mkdtemp(
    path.join(tmpdir(), "opencreatoros-create-race-"),
  );
  const args = [
    "create",
    "--topic",
    "并发幂等创建",
    "--idempotency-key",
    "same-request",
    "--workspace",
    workspace,
    "--json",
  ];
  const results = await Promise.all([runCliAsync(args), runCliAsync(args)]);

  assert.deepEqual(
    results.map((result) => result.status),
    [0, 0],
  );
  const views = results.map((result) => JSON.parse(result.stdout));
  assert.equal(views[0].task_id, views[1].task_id);
  assert.equal(
    views.filter((view) => view.idempotent_replay).length,
    1,
  );
});

test("concurrent identical decisions replay without duplicate events", async () => {
  const workspace = await mkdtemp(
    path.join(tmpdir(), "opencreatoros-decision-race-"),
  );
  const created = JSON.parse(
    runCli([
      "create",
      "--topic",
      "并发相同决策",
      "--workspace",
      workspace,
      "--json",
    ]).stdout,
  );
  const args = [
    "decide",
    created.task_id,
    "--decision",
    "approve",
    "--workspace",
    workspace,
    "--json",
  ];
  const results = await Promise.all([runCliAsync(args), runCliAsync(args)]);

  assert.deepEqual(
    results.map((result) => result.status),
    [0, 0],
  );
  const views = results.map((result) => JSON.parse(result.stdout));
  assert.equal(
    views.filter((view) => view.idempotent_replay).length,
    1,
  );
  const eventsPath = path.join(
    workspace,
    ".opencreatoros",
    "tasks",
    created.task_id,
    "events.jsonl",
  );
  assert.equal(readFileSync(eventsPath, "utf8").trim().split("\n").length, 3);
});

test("CLI returns stable errors for missing input and unknown flags", () => {
  const missing = runCli(["create", "--json"]);
  assert.equal(missing.status, 2);
  assert.deepEqual(JSON.parse(missing.stderr), {
    error: "USAGE_ERROR",
    message: "topic is required",
  });

  const unknown = runCli([
    "create",
    "--topic",
    "test",
    "--telemetry",
    "on",
  ]);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /unknown flag/);
});

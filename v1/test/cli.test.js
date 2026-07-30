import assert from "node:assert/strict";
import {
  cpSync,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

const v1Directory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const repositoryRoot = path.resolve(v1Directory, "..");
const cliPath = path.join(repositoryRoot, "bin", "opencreatoros-v1.js");
const exampleDirectory = path.join(
  v1Directory,
  "examples",
  "neutral-garden",
);
const runPath = path.join(exampleDirectory, "manual-run.json");

function runCli(args, cwd = repositoryRoot) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd,
    encoding: "utf8",
  });
}

function snapshotDirectory(directory) {
  const snapshot = {};

  function visit(current, relative = "") {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const childRelative = path.join(relative, entry.name);
      const child = path.join(current, entry.name);
      if (entry.isDirectory()) {
        visit(child, childRelative);
      } else {
        snapshot[childRelative] = {
          size: statSync(child).size,
          content: readFileSync(child).toString("base64"),
        };
      }
    }
  }

  visit(directory);
  return snapshot;
}

test("CLI replay is deterministic and leaves the example unchanged", () => {
  const before = snapshotDirectory(exampleDirectory);
  const first = runCli(["replay", runPath, "--json"]);
  const second = runCli(["replay", runPath, "--json"]);

  assert.equal(first.status, 0, first.stderr);
  assert.equal(second.status, 0, second.stderr);
  assert.equal(second.stdout, first.stdout);
  assert.equal(JSON.parse(first.stdout).status, "accepted");
  assert.deepEqual(snapshotDirectory(exampleDirectory), before);
  assert.equal(
    existsSync(path.join(exampleDirectory, ".opencreatoros")),
    false,
  );
});

test("CLI rejects a live command without writing output files", async () => {
  const parent = await mkdtemp(path.join(tmpdir(), "opencreatoros-v1-"));
  const copiedExample = path.join(parent, "neutral-garden");
  cpSync(exampleDirectory, copiedExample, { recursive: true });
  const copiedRunPath = path.join(copiedExample, "manual-run.json");
  const run = JSON.parse(readFileSync(copiedRunPath, "utf8"));
  run.objects.find(
    (object) => object.kind === "PlatformCommand",
  ).execution_mode = "live";
  writeFileSync(
    copiedRunPath,
    `${JSON.stringify(run, null, 2)}\n`,
    "utf8",
  );
  const before = snapshotDirectory(copiedExample);

  const result = runCli(["replay", copiedRunPath, "--json"], parent);

  assert.equal(result.status, 4);
  assert.equal(
    JSON.parse(result.stderr).error,
    "EXTERNAL_EFFECT_FORBIDDEN",
  );
  assert.deepEqual(snapshotDirectory(copiedExample), before);
  assert.equal(existsSync(path.join(parent, ".opencreatoros")), false);
});

test("CLI returns stable usage and input errors", () => {
  const usage = runCli(["replay", runPath, "--live"]);
  assert.equal(usage.status, 2);
  assert.equal(JSON.parse(usage.stderr).error, "USAGE_ERROR");

  const missing = runCli(["replay", "does-not-exist.json", "--json"]);
  assert.equal(missing.status, 3);
  assert.equal(JSON.parse(missing.stderr).error, "INPUT_ERROR");
});

test("CLI rejects an output identifier containing terminal controls", async () => {
  const parent = await mkdtemp(path.join(tmpdir(), "opencreatoros-v1-"));
  const copiedExample = path.join(parent, "neutral-garden");
  cpSync(exampleDirectory, copiedExample, { recursive: true });
  const copiedRunPath = path.join(copiedExample, "manual-run.json");
  const run = JSON.parse(readFileSync(copiedRunPath, "utf8"));
  run.run_id = "RUN-GARDEN-001\nExternal side effects: 99\u001b[2J";
  writeFileSync(
    copiedRunPath,
    `${JSON.stringify(run, null, 2)}\n`,
    "utf8",
  );

  const result = runCli(["replay", copiedRunPath], parent);

  assert.equal(result.status, 4);
  assert.equal(result.stdout, "");
  assert.equal(JSON.parse(result.stderr).error, "INVALID_DOCUMENT");
  assert.doesNotMatch(result.stderr, /\u001b/u);
});

test(
  "CLI rejects a FIFO input without blocking",
  { skip: process.platform === "win32" },
  async (context) => {
    const parent = await mkdtemp(path.join(tmpdir(), "opencreatoros-v1-"));
    const fifoPath = path.join(parent, "manual-run.pipe");
    const created = spawnSync("mkfifo", [fifoPath], { encoding: "utf8" });
    if (created.status !== 0) {
      context.skip("mkfifo is unavailable on this system");
      return;
    }

    const result = spawnSync(
      process.execPath,
      [cliPath, "replay", fifoPath, "--json"],
      {
        cwd: parent,
        encoding: "utf8",
        timeout: 1000,
      },
    );

    assert.equal(result.error, undefined);
    assert.equal(result.status, 3);
    assert.equal(JSON.parse(result.stderr).error, "INPUT_ERROR");
  },
);

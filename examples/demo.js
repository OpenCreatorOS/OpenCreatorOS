import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline/promises";

import { CreatorOpsService } from "../src/service.js";

function flagValue(name) {
  const index = process.argv.indexOf(name);
  return index === -1 ? null : process.argv[index + 1];
}

const workspace = mkdtempSync(path.join(tmpdir(), "opencreatoros-demo-"));
const service = new CreatorOpsService({ workspace });
const created = service.createContentTask(
  {
    topic: "AI 能否在保留人工决策权的情况下运营技术账号？",
    audience: "AI 与自动化开发者",
    goal: "验证内容任务、决策和审计能否形成最小闭环",
    language: "zh-CN",
    format: "video",
  },
  {
    idempotencyKey: "opencreatoros-demo",
  },
);

console.log(readFileSync(created.paths.decision_pack_path, "utf8"));

let decision = flagValue("--decision");
let reason = flagValue("--reason") || "";
let terminal;

if (!decision) {
  if (!process.stdin.isTTY) {
    throw new Error(
      "interactive demo requires a terminal; use --decision approve for automation",
    );
  }
  terminal = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  decision = await terminal.question(
    "Choose a decision [approve/revise/reject]: ",
  );
  if (decision.trim().toLowerCase() === "revise") {
    reason = await terminal.question("Revision reason: ");
  }
}

terminal?.close();

const decided = service.decideContentTask(created.task.task_id, {
  decision,
  reason,
});
const events = readFileSync(decided.paths.events_path, "utf8")
  .trim()
  .split("\n")
  .map((line) => JSON.parse(line));

console.log(
  JSON.stringify(
    {
      workspace,
      task_id: created.task.task_id,
      before_decision: "WAITING_HUMAN",
      decision: decided.resolution.decision,
      after_decision: decided.status,
      audit_event_count: events.length,
      decision_pack: created.paths.decision_pack_path,
      events: decided.paths.events_path,
    },
    null,
    2,
  ),
);

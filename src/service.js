import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildAuditEvent,
  buildContentTask,
  createIdFactory,
  hashJson,
  hashText,
  normalizeDecisionInput,
  TASK_STATUS,
} from "./model.js";
import { renderDecisionPack } from "./decision-pack.js";
import { WorkspaceStore } from "./store.js";

const CLI_PATH = fileURLToPath(
  new URL("../bin/opencreatoros.js", import.meta.url),
);

export class CreatorOpsService {
  constructor({
    workspace = ".",
    now = () => new Date().toISOString(),
    ids = createIdFactory(),
  } = {}) {
    this.store = new WorkspaceStore(workspace);
    this.workspaceArgument = path.resolve(workspace);
    this.now = now;
    this.ids = ids;
  }

  createContentTask(input, { idempotencyKey } = {}) {
    const task = buildContentTask(input, {
      idempotencyKey,
      now: this.now,
      ids: this.ids,
    });
    const decisionPack = renderDecisionPack(task, {
      workspaceArgument: this.workspaceArgument,
      runtimePath: process.execPath,
      cliPath: CLI_PATH,
    });
    const events = [
      buildAuditEvent(
        {
          kind: "content_task.created",
          taskId: task.task_id,
          actorType: "system",
          data: {
            to_status: TASK_STATUS.WAITING_HUMAN,
            external_effect: false,
            task_definition_hash: hashJson(task),
          },
        },
        { now: this.now, ids: this.ids },
      ),
      buildAuditEvent(
        {
          kind: "decision.requested",
          taskId: task.task_id,
          actorType: "system",
          data: {
            status: TASK_STATUS.WAITING_HUMAN,
            recommendation: task.decision_request.recommendation,
            default_without_response:
              task.decision_request.default_without_response,
            decision_pack_hash: hashText(decisionPack),
          },
        },
        { now: this.now, ids: this.ids },
      ),
    ];

    return this.store.createTask(task, decisionPack, events);
  }

  decideContentTask(taskId, input) {
    const normalized = normalizeDecisionInput(input);
    const event = buildAuditEvent(
      {
        kind: "decision.recorded",
        taskId,
        actorType: "human",
        data: {
          decision: normalized.decision,
          reason: normalized.reason,
          from_status: TASK_STATUS.WAITING_HUMAN,
          to_status: normalized.resulting_status,
        },
      },
      { now: this.now, ids: this.ids },
    );

    return this.store.recordDecision(taskId, normalized, event);
  }

  getContentTask(taskId) {
    return this.store.readSnapshot(taskId);
  }
}

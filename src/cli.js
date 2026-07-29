import { OpenCreatorOSError, UsageError } from "./errors.js";
import { CreatorOpsService } from "./service.js";

const HELP = `OpenCreatorOS local governance loop

Usage:
  opencreatoros create --topic <text> [options]
  opencreatoros decide <task-id> --decision <approve|revise|reject> [options]
  opencreatoros status <task-id> [--json] [--workspace <path>]

Create options:
  --audience <text>         Target audience
  --goal <text>             Validation goal
  --language <text>         Content language (default: zh-CN)
  --format <text>           Content format (default: video)
  --idempotency-key <text>  Retry key; only its SHA-256 hash is stored
  --workspace <path>        Parent for .opencreatoros data (default: current directory)
  --json                    Emit machine-readable JSON

Decision options:
  --decision <value>        approve, revise, or reject
  --reason <text>           Required for revise; optional otherwise
  --workspace <path>        Parent for .opencreatoros data (default: current directory)
  --json                    Emit machine-readable JSON

The CLI has no network access or telemetry. Workspace files are local plaintext
and may contain unpublished content; protect and exclude the directory from Git.
`;

const ALLOWED_FLAGS = Object.freeze({
  create: new Set([
    "topic",
    "audience",
    "goal",
    "language",
    "format",
    "idempotency-key",
    "workspace",
    "json",
    "help",
  ]),
  decide: new Set([
    "decision",
    "reason",
    "workspace",
    "json",
    "help",
  ]),
  status: new Set(["workspace", "json", "help"]),
});

function parseArguments(args) {
  const positionals = [];
  const flags = {};

  for (let index = 0; index < args.length; index += 1) {
    const token = args[index];
    if (!token.startsWith("--")) {
      positionals.push(token);
      continue;
    }

    const key = token.slice(2);
    if (key === "json" || key === "help") {
      flags[key] = true;
      continue;
    }

    const value = args[index + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new UsageError(`--${key} requires a value`);
    }
    flags[key] = value;
    index += 1;
  }

  return { positionals, flags };
}

function assertAllowedFlags(command, flags) {
  const allowed = ALLOWED_FLAGS[command];
  if (!allowed) {
    return;
  }
  for (const key of Object.keys(flags)) {
    if (!allowed.has(key)) {
      throw new UsageError(`unknown flag for ${command}: --${key}`);
    }
  }
}

function writeJson(stream, value) {
  stream.write(`${JSON.stringify(value, null, 2)}\n`);
}

function createResultView(result) {
  return {
    task_id: result.task.task_id,
    status: result.status,
    idempotent_replay: result.idempotent_replay,
    task_directory: result.paths.task_directory,
    decision_pack_path: result.paths.decision_pack_path,
    events_path: result.paths.events_path,
  };
}

function decisionResultView(result) {
  return {
    task_id: result.task.task_id,
    status: result.status,
    decision: result.resolution.decision,
    idempotent_replay: result.idempotent_replay,
    task_directory: result.paths.task_directory,
    events_path: result.paths.events_path,
  };
}

function statusResultView(result) {
  return {
    task: result.task,
    status: result.status,
    resolution: result.resolution,
  };
}

export async function runCli(
  args,
  {
    stdout,
    stderr,
    serviceFactory = (options) => new CreatorOpsService(options),
  },
) {
  try {
    const { positionals, flags } = parseArguments(args);
    const command = positionals[0];

    if (!command || command === "help" || flags.help) {
      stdout.write(HELP);
      return 0;
    }
    if (!ALLOWED_FLAGS[command]) {
      throw new UsageError(`unknown command: ${command}`);
    }

    assertAllowedFlags(command, flags);
    const service = serviceFactory({
      workspace: flags.workspace || ".",
    });

    if (command === "create") {
      if (positionals.length !== 1) {
        throw new UsageError("create does not accept positional arguments");
      }

      const result = service.createContentTask(
        {
          topic: flags.topic,
          audience: flags.audience,
          goal: flags.goal,
          language: flags.language,
          format: flags.format,
        },
        {
          idempotencyKey: flags["idempotency-key"],
        },
      );
      const view = createResultView(result);

      if (flags.json) {
        writeJson(stdout, view);
      } else {
        const replayNote = view.idempotent_replay
          ? " (idempotent replay)"
          : "";
        stdout.write(
          `Created ${view.task_id} in ${view.status}${replayNote}\nDecision pack: ${view.decision_pack_path}\nDefault without a decision: pause\n`,
        );
      }
      return 0;
    }

    if (command === "decide") {
      const taskId = positionals[1];
      if (!taskId || positionals.length !== 2) {
        throw new UsageError("decide requires exactly one task id");
      }

      const result = service.decideContentTask(taskId, {
        decision: flags.decision,
        reason: flags.reason,
      });
      const view = decisionResultView(result);

      if (flags.json) {
        writeJson(stdout, view);
      } else {
        const replayNote = view.idempotent_replay
          ? " (idempotent replay)"
          : "";
        stdout.write(
          `Recorded ${view.decision} for ${view.task_id}: ${view.status}${replayNote}\n`,
        );
      }
      return 0;
    }

    const taskId = positionals[1];
    if (!taskId || positionals.length !== 2) {
      throw new UsageError("status requires exactly one task id");
    }
    const view = statusResultView(service.getContentTask(taskId));
    if (flags.json) {
      writeJson(stdout, view);
    } else {
      stdout.write(
        `${view.task.task_id}: ${view.status}\nDecision: ${view.resolution?.decision || "pending"}\n`,
      );
    }
    return 0;
  } catch (error) {
    if (error instanceof OpenCreatorOSError) {
      writeJson(stderr, {
        error: error.code,
        message: error.message,
      });
      return error.exitCode;
    }

    writeJson(stderr, {
      error: "INTERNAL_ERROR",
      message: error.message,
    });
    return 1;
  }
}

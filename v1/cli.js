import { lstatSync, readFileSync } from "node:fs";
import path from "node:path";

import { ManualRunError, replayManualRun } from "./manual-run.js";

const HELP = `OpenCreatorOS v1 manual-loop replay

Usage:
  opencreatoros-v1 replay <manual-run.json> [--json]

The command only reads the run record and its declared local evidence files.
It validates and replays recorded handoffs; it never executes PlatformCommand,
writes workspace state, accesses the network, or contacts a real platform.
`;

class V1UsageError extends Error {}

const MAX_MANUAL_RUN_BYTES = 2 * 1024 * 1024;

function parseArguments(args) {
  const positionals = [];
  let json = false;

  for (const token of args) {
    if (token === "--json") {
      json = true;
    } else if (token === "--help") {
      return { help: true, json, positionals };
    } else if (token.startsWith("--")) {
      throw new V1UsageError(`unknown flag: ${token}`);
    } else {
      positionals.push(token);
    }
  }
  return { help: false, json, positionals };
}

function writeJson(stream, value) {
  stream.write(`${JSON.stringify(value, null, 2)}\n`);
}

export async function runV1Cli(args, { stdout, stderr }) {
  try {
    const parsed = parseArguments(args);
    if (parsed.help || parsed.positionals.length === 0) {
      stdout.write(HELP);
      return 0;
    }
    if (
      parsed.positionals[0] !== "replay" ||
      parsed.positionals.length !== 2
    ) {
      throw new V1UsageError(
        "replay requires exactly one manual-run JSON path",
      );
    }

    const inputPath = path.resolve(parsed.positionals[1]);
    let document;
    try {
      const inputStat = lstatSync(inputPath);
      if (!inputStat.isFile()) {
        throw new Error("manual run must be a regular file");
      }
      if (inputStat.size > MAX_MANUAL_RUN_BYTES) {
        throw new Error(
          `manual run exceeds the ${MAX_MANUAL_RUN_BYTES}-byte input limit`,
        );
      }
      document = JSON.parse(readFileSync(inputPath, "utf8"));
    } catch (error) {
      writeJson(stderr, {
        error: "INPUT_ERROR",
        message: `cannot read manual run: ${error.message}`,
      });
      return 3;
    }

    const result = replayManualRun(document, {
      baseDirectory: path.dirname(inputPath),
    });
    if (parsed.json) {
      writeJson(stdout, result);
    } else {
      stdout.write(
        [
          `Accepted ${result.run_id} for ${result.media_instance_id}`,
          `Replayed ${result.steps_replayed.length} recorded handoffs`,
          `Next ContentBrief: ${result.next_content_brief_ref}`,
          "External side effects: 0",
          "",
        ].join("\n"),
      );
    }
    return 0;
  } catch (error) {
    if (error instanceof V1UsageError) {
      writeJson(stderr, {
        error: "USAGE_ERROR",
        message: error.message,
      });
      return 2;
    }
    if (error instanceof ManualRunError) {
      writeJson(stderr, {
        error: error.code,
        message: error.message,
      });
      return 4;
    }
    writeJson(stderr, {
      error: "INTERNAL_ERROR",
      message: error.message,
    });
    return 1;
  }
}

#!/usr/bin/env node

import { runV1Cli } from "../v1/cli.js";

const exitCode = await runV1Cli(process.argv.slice(2), {
  stdout: process.stdout,
  stderr: process.stderr,
});

process.exitCode = exitCode;

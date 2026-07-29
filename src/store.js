import {
  appendFileSync,
  closeSync,
  existsSync,
  fsyncSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import { ConflictError, NotFoundError } from "./errors.js";
import {
  hashJson,
  hashText,
  reduceTaskState,
  TASK_ID_PATTERN,
  validateTaskId,
} from "./model.js";

const DIRECTORY_MODE = 0o700;
const FILE_MODE = 0o600;
const LOCK_WAIT_MILLISECONDS = 2_000;
const LOCK_POLL_MILLISECONDS = 20;
const INVALID_LOCK_STALE_MILLISECONDS = 30_000;
const WORKSPACE_IGNORE_BLOCK = [
  "# OpenCreatorOS local runtime data",
  "/.opencreatoros/",
  "",
].join("\n");
const sleepBuffer = new Int32Array(new SharedArrayBuffer(4));

function ensureDirectory(directoryPath) {
  mkdirSync(directoryPath, {
    recursive: true,
    mode: DIRECTORY_MODE,
  });
}

function writeNewFile(filePath, content, mode = FILE_MODE) {
  writeFileSync(filePath, content, {
    encoding: "utf8",
    mode,
    flag: "wx",
  });
}

function atomicReplaceFile(filePath, content) {
  const temporaryPath = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  let handle;
  let temporaryFileCreated = false;
  try {
    handle = openSync(temporaryPath, "wx", FILE_MODE);
    temporaryFileCreated = true;
    writeFileSync(handle, content, "utf8");
    fsyncSync(handle);
    closeSync(handle);
    handle = undefined;
    renameSync(temporaryPath, filePath);
  } catch (error) {
    if (handle !== undefined) {
      try {
        closeSync(handle);
      } catch {
        // Cleanup below still removes the temporary file.
      }
    }
    if (temporaryFileCreated) {
      rmSync(temporaryPath, { force: true });
    }
    throw error;
  }
}

function appendTextFile(filePath, content) {
  const handle = openSync(filePath, "a");
  try {
    appendFileSync(handle, content, "utf8");
    fsyncSync(handle);
  } finally {
    closeSync(handle);
  }
}

function parseJsonFile(filePath, description) {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    throw new ConflictError(
      `${description} is not valid JSON: ${error.message}`,
    );
  }
}

function rejectSymlink(filePath, description) {
  if (lstatSync(filePath).isSymbolicLink()) {
    throw new ConflictError(`${description} must not be a symbolic link`);
  }
}

function sleep(milliseconds) {
  Atomics.wait(sleepBuffer, 0, 0, milliseconds);
}

function processIsAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}

function parseEventLog(filePath, taskId) {
  let content;
  try {
    rejectSymlink(filePath, `event log for ${taskId}`);
    content = readFileSync(filePath, "utf8");
  } catch (error) {
    throw new ConflictError(
      `cannot read event log for ${taskId}: ${error.message}`,
    );
  }

  if (!content.endsWith("\n")) {
    throw new ConflictError(
      `event log for ${taskId} is truncated: missing final newline`,
    );
  }

  const lines = content.slice(0, -1).split("\n");
  if (lines.length === 0 || lines.some((line) => line === "")) {
    throw new ConflictError(`event log for ${taskId} contains an empty event`);
  }

  return lines.map((line, index) => {
    try {
      return JSON.parse(line);
    } catch (error) {
      throw new ConflictError(
        `event ${index + 1} for ${taskId} is invalid JSON: ${error.message}`,
      );
    }
  });
}

export class WorkspaceStore {
  constructor(workspacePath) {
    this.requestedWorkspace = path.resolve(workspacePath);
    this.workspace = this.requestedWorkspace;
    this.requestedRoot = path.join(this.workspace, ".opencreatoros");
    this.root = this.requestedRoot;
    this.tasksDirectory = path.join(this.root, "tasks");
    this.lockPath = path.join(this.root, ".write.lock");
    this.workspaceIgnorePath = path.join(this.workspace, ".gitignore");
  }

  configureWorkspace({ create }) {
    if (create) {
      ensureDirectory(this.requestedWorkspace);
    } else if (!existsSync(this.requestedWorkspace)) {
      throw new NotFoundError("workspace not found");
    }

    this.workspace = realpathSync(this.requestedWorkspace);
    this.requestedRoot = path.join(this.workspace, ".opencreatoros");
    this.workspaceIgnorePath = path.join(this.workspace, ".gitignore");

    if (existsSync(this.requestedRoot)) {
      rejectSymlink(this.requestedRoot, "OpenCreatorOS runtime directory");
    } else if (create) {
      ensureDirectory(this.requestedRoot);
    } else {
      throw new NotFoundError("OpenCreatorOS runtime directory not found");
    }

    this.root = realpathSync(this.requestedRoot);
    if (this.root !== this.requestedRoot) {
      throw new ConflictError(
        "OpenCreatorOS runtime directory escapes the workspace",
      );
    }
    this.tasksDirectory = path.join(this.root, "tasks");
    this.lockPath = path.join(this.root, ".write.lock");

    if (existsSync(this.tasksDirectory)) {
      rejectSymlink(this.tasksDirectory, "tasks directory");
    } else if (create) {
      ensureDirectory(this.tasksDirectory);
    } else {
      throw new NotFoundError("workspace tasks directory not found");
    }

    if (realpathSync(this.tasksDirectory) !== this.tasksDirectory) {
      throw new ConflictError("tasks directory escapes the workspace");
    }
  }

  protectWorkspaceFromGit() {
    if (!existsSync(this.workspaceIgnorePath)) {
      try {
        writeNewFile(this.workspaceIgnorePath, WORKSPACE_IGNORE_BLOCK, 0o644);
        return;
      } catch (error) {
        if (error.code !== "EEXIST") {
          throw error;
        }
      }
    }

    rejectSymlink(this.workspaceIgnorePath, "workspace .gitignore");
    const ignoreContent = readFileSync(this.workspaceIgnorePath, "utf8");
    const alreadyIgnored = ignoreContent
      .split(/\r?\n/u)
      .some((line) => /^\/?\.opencreatoros\/?$/u.test(line.trim()));
    if (!alreadyIgnored) {
      const separator =
        ignoreContent === "" || ignoreContent.endsWith("\n") ? "" : "\n";
      appendTextFile(
        this.workspaceIgnorePath,
        `${separator}${WORKSPACE_IGNORE_BLOCK}`,
      );
    }
  }

  assertWorkspaceReadable() {
    this.configureWorkspace({ create: false });
  }

  assertWithinRoot(candidatePath) {
    const relativePath = path.relative(this.root, path.resolve(candidatePath));
    if (
      relativePath === "" ||
      relativePath === ".." ||
      relativePath.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relativePath)
    ) {
      throw new ConflictError("resolved path escapes the workspace");
    }
    return candidatePath;
  }

  withWriteLock(operation) {
    this.configureWorkspace({ create: true });
    const lockHandle = this.acquireWriteLock();
    try {
      this.protectWorkspaceFromGit();
      return operation();
    } finally {
      try {
        closeSync(lockHandle);
      } catch {
        // Removing the lock is more important than surfacing close errors.
      }
      rmSync(this.lockPath, { force: true });
    }
  }

  acquireWriteLock() {
    const deadline = Date.now() + LOCK_WAIT_MILLISECONDS;

    while (true) {
      try {
        const lockHandle = openSync(this.lockPath, "wx", FILE_MODE);
        try {
          writeFileSync(
            lockHandle,
            `${JSON.stringify({
              pid: process.pid,
              created_at: new Date().toISOString(),
            })}\n`,
            "utf8",
          );
          fsyncSync(lockHandle);
          return lockHandle;
        } catch (error) {
          try {
            closeSync(lockHandle);
          } finally {
            rmSync(this.lockPath, { force: true });
          }
          throw error;
        }
      } catch (error) {
        if (error.code !== "EEXIST") {
          throw error;
        }
        if (this.removeStaleLock()) {
          continue;
        }
        if (Date.now() >= deadline) {
          throw new ConflictError(
            "workspace remained locked after waiting 2 seconds",
          );
        }
        sleep(LOCK_POLL_MILLISECONDS);
      }
    }
  }

  removeStaleLock() {
    try {
      rejectSymlink(this.lockPath, "workspace lock");
      const metadata = parseJsonFile(this.lockPath, "workspace lock");
      if (
        Number.isInteger(metadata.pid) &&
        metadata.pid > 0 &&
        typeof metadata.created_at === "string"
      ) {
        if (processIsAlive(metadata.pid)) {
          return false;
        }
        rmSync(this.lockPath, { force: true });
        return true;
      }

      const age = Date.now() - statSync(this.lockPath).mtimeMs;
      if (age < INVALID_LOCK_STALE_MILLISECONDS) {
        return false;
      }
      rmSync(this.lockPath, { force: true });
      return true;
    } catch (error) {
      if (error.code === "ENOENT") {
        return true;
      }
      if (error instanceof ConflictError) {
        const age = Date.now() - statSync(this.lockPath).mtimeMs;
        if (age < INVALID_LOCK_STALE_MILLISECONDS) {
          return false;
        }
        rmSync(this.lockPath, { force: true });
        return true;
      }
      throw error;
    }
  }

  taskDirectory(taskId) {
    const validatedTaskId = validateTaskId(taskId);
    this.assertWorkspaceReadable();
    const directoryPath = this.assertWithinRoot(
      path.join(this.tasksDirectory, validatedTaskId),
    );
    if (existsSync(directoryPath)) {
      rejectSymlink(directoryPath, `task directory ${taskId}`);
    }
    return directoryPath;
  }

  taskPath(taskId) {
    return path.join(this.taskDirectory(taskId), "task.json");
  }

  decisionPackPath(taskId) {
    return path.join(this.taskDirectory(taskId), "decision.request.md");
  }

  eventsPath(taskId) {
    return path.join(this.taskDirectory(taskId), "events.jsonl");
  }

  pathsFor(taskId) {
    return {
      task_directory: this.taskDirectory(taskId),
      task_path: this.taskPath(taskId),
      decision_pack_path: this.decisionPackPath(taskId),
      events_path: this.eventsPath(taskId),
    };
  }

  readTask(taskId) {
    const taskPath = this.taskPath(taskId);
    if (!existsSync(taskPath)) {
      throw new NotFoundError(`task not found: ${taskId}`);
    }
    rejectSymlink(taskPath, `task file ${taskId}`);
    const task = parseJsonFile(taskPath, `task ${taskId}`);
    if (task.task_id !== taskId) {
      throw new ConflictError(
        `task file ${taskId} contains a mismatched task id`,
      );
    }
    return task;
  }

  readSnapshot(taskId) {
    const task = this.readTask(taskId);
    const decisionPackPath = this.decisionPackPath(taskId);
    if (!existsSync(decisionPackPath)) {
      throw new ConflictError(`decision pack not found: ${taskId}`);
    }
    rejectSymlink(decisionPackPath, `decision pack ${taskId}`);
    const decisionPack = readFileSync(decisionPackPath, "utf8");
    const events = parseEventLog(this.eventsPath(taskId), taskId);
    const state = reduceTaskState(taskId, events);

    const creationEvent = events.find(
      (event) => event.kind === "content_task.created",
    );
    const requestEvent = events.find(
      (event) => event.kind === "decision.requested",
    );
    if (creationEvent?.data?.task_definition_hash !== hashJson(task)) {
      throw new ConflictError(`task definition hash mismatch: ${taskId}`);
    }
    if (requestEvent?.data?.decision_pack_hash !== hashText(decisionPack)) {
      throw new ConflictError(`decision pack hash mismatch: ${taskId}`);
    }

    return { task, events, ...state };
  }

  findByIdempotencyHash(idempotencyKeyHash) {
    if (!idempotencyKeyHash) {
      return null;
    }
    this.assertWorkspaceReadable();
    let match = null;

    for (const entry of readdirSync(this.tasksDirectory, {
      withFileTypes: true,
    })) {
      if (!entry.isDirectory() || !TASK_ID_PATTERN.test(entry.name)) {
        continue;
      }
      const task = this.readTask(entry.name);
      if (task.task_id !== entry.name) {
        throw new ConflictError(
          `task directory ${entry.name} contains a mismatched task id`,
        );
      }
      if (
        task.request_identity?.idempotency_key_hash !== idempotencyKeyHash
      ) {
        continue;
      }
      if (match) {
        throw new ConflictError(
          `multiple tasks share one idempotency key hash`,
        );
      }
      match = task;
    }
    return match;
  }

  createTask(task, decisionPack, initialEvents) {
    return this.withWriteLock(() => {
      const initialState = reduceTaskState(task.task_id, initialEvents);
      if (
        initialState.status !== "WAITING_HUMAN" ||
        initialState.resolution !== null
      ) {
        throw new ConflictError("new task events do not describe a pending task");
      }

      const existing = this.findByIdempotencyHash(
        task.request_identity.idempotency_key_hash,
      );
      if (existing) {
        if (
          existing.request_identity.normalized_input_hash !==
          task.request_identity.normalized_input_hash
        ) {
          throw new ConflictError(
            "idempotency key was already used with different input",
          );
        }
        const snapshot = this.readSnapshot(existing.task_id);
        return {
          ...snapshot,
          idempotent_replay: true,
          paths: this.pathsFor(existing.task_id),
        };
      }

      const finalDirectory = this.taskDirectory(task.task_id);
      if (existsSync(finalDirectory)) {
        throw new ConflictError(`task already exists: ${task.task_id}`);
      }

      const stagingDirectory = this.assertWithinRoot(
        path.join(
          this.tasksDirectory,
          `.tmp-${task.task_id}-${process.pid}`,
        ),
      );

      let stagingDirectoryCreated = false;
      try {
        mkdirSync(stagingDirectory, { mode: DIRECTORY_MODE });
        stagingDirectoryCreated = true;
        writeNewFile(
          path.join(stagingDirectory, "task.json"),
          `${JSON.stringify(task, null, 2)}\n`,
        );
        writeNewFile(
          path.join(stagingDirectory, "decision.request.md"),
          decisionPack,
        );
        writeNewFile(
          path.join(stagingDirectory, "events.jsonl"),
          initialEvents
            .map((event) => JSON.stringify(event))
            .join("\n")
            .concat("\n"),
        );
        renameSync(stagingDirectory, finalDirectory);
      } catch (error) {
        if (stagingDirectoryCreated) {
          rmSync(stagingDirectory, { recursive: true, force: true });
        }
        throw error;
      }

      return {
        ...this.readSnapshot(task.task_id),
        idempotent_replay: false,
        paths: this.pathsFor(task.task_id),
      };
    });
  }

  recordDecision(taskId, normalizedDecision, event) {
    return this.withWriteLock(() => {
      const snapshot = this.readSnapshot(taskId);
      if (snapshot.resolution) {
        if (
          snapshot.resolution.decision === normalizedDecision.decision &&
          snapshot.resolution.reason === normalizedDecision.reason
        ) {
          return {
            ...snapshot,
            idempotent_replay: true,
            paths: this.pathsFor(taskId),
          };
        }
        throw new ConflictError(
          `task ${taskId} already has a different decision`,
        );
      }

      const eventsPath = this.eventsPath(taskId);
      const candidateEvents = [...snapshot.events, event];
      const candidateState = reduceTaskState(taskId, candidateEvents);
      if (
        candidateState.status !== normalizedDecision.resulting_status ||
        candidateState.resolution?.decision !== normalizedDecision.decision ||
        candidateState.resolution?.reason !== normalizedDecision.reason
      ) {
        throw new ConflictError("candidate decision event is inconsistent");
      }
      atomicReplaceFile(
        eventsPath,
        `${candidateEvents.map((item) => JSON.stringify(item)).join("\n")}\n`,
      );
      return {
        task: snapshot.task,
        events: candidateEvents,
        ...candidateState,
        idempotent_replay: false,
        paths: this.pathsFor(taskId),
      };
    });
  }
}

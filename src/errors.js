export class OpenCreatorOSError extends Error {
  constructor(message, { code = "INTERNAL_ERROR", exitCode = 1 } = {}) {
    super(message);
    this.name = "OpenCreatorOSError";
    this.code = code;
    this.exitCode = exitCode;
  }
}

export class UsageError extends OpenCreatorOSError {
  constructor(message) {
    super(message, { code: "USAGE_ERROR", exitCode: 2 });
    this.name = "UsageError";
  }
}

export class NotFoundError extends OpenCreatorOSError {
  constructor(message) {
    super(message, { code: "NOT_FOUND", exitCode: 3 });
    this.name = "NotFoundError";
  }
}

export class ConflictError extends OpenCreatorOSError {
  constructor(message) {
    super(message, { code: "CONFLICT", exitCode: 4 });
    this.name = "ConflictError";
  }
}

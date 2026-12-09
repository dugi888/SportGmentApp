/**
 * Typed failures of the clip store. Each maps to one HTTP status in the web app
 * (`clipErrorResponse` in apps/web/src/lib/clips.ts).
 */
export class ClipError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = new.target.name
  }
}

/** CLIP_STORAGE=none: this deployment has no clip storage. */
export class ClipStorageDisabledError extends ClipError {
  constructor() {
    super("Clip storage isn't set up on this deployment.", 503)
  }
}

/** The disk (ENOSPC) or the quota is full. */
export class ClipStorageFullError extends ClipError {
  constructor(message = 'Clip storage is full.') {
    super(message, 507)
  }
}

/** The directory is missing or not writable, or the lock can't be taken. Try again later. */
export class ClipStorageUnavailableError extends ClipError {
  constructor(message = 'Clip storage is unavailable.', options?: ErrorOptions) {
    super(message, 503)
    if (options?.cause) this.cause = options.cause
  }
}

/** The record doesn't exist (or the upload expired). */
export class ClipNotFoundError extends ClipError {
  constructor(message = 'Not found.') {
    super(message, 404)
  }
}

/** The change conflicts with the stored data: a name taken, a folder not empty, a cycle. */
export class ClipConflictError extends ClipError {
  constructor(message: string) {
    super(message, 409)
  }
}

/** The request or the uploaded bytes are invalid: wrong size, not a JPEG, not an H.264 MP4. */
export class ClipInvalidError extends ClipError {
  constructor(message: string) {
    super(message, 422)
  }
}

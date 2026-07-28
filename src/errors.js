export const EXIT_CODES = Object.freeze({
  OK: 0,
  DESYNC: 2,
  INVALID_REPLAY: 3,
  USAGE: 64,
  INTERNAL: 70,
});

export class DesyncLensError extends Error {
  constructor(message, { code = "DESYNC_LENS_ERROR", details = undefined } = {}) {
    super(message);
    this.name = "DesyncLensError";
    this.code = code;
    this.details = details;
  }
}

export {
  captureFromPaths,
  loadAdapter,
  readInputs,
  runAdapter,
} from "./adapter.js";
export {
  canonicalize,
  cloneJson,
  jsonEqual,
} from "./canonical.js";
export {
  compareReplayFiles,
  compareReplays,
  readReplay,
} from "./compare.js";
export {
  DEFAULT_COMPARE_CONFIG,
  normalizeCompareConfig,
  readCompareConfig,
} from "./config.js";
export {
  diffValues,
  pointerPatternMatches,
} from "./diff.js";
export { runDemo } from "./demo.js";
export {
  DesyncLensError,
  EXIT_CODES,
} from "./errors.js";
export {
  computeFrameHash,
  computeInitialHash,
  sha256,
} from "./hash.js";
export {
  minimizeFromPaths,
  minimizeInputs,
} from "./minimize.js";
export { generateHtmlReport } from "./report.js";
export {
  REPLAY_FORMAT,
  ReplayRecorder,
  rehashReplay,
} from "./replay.js";
export { createRng } from "./rng.js";
export { validateReplay } from "./schema.js";

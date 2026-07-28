export type JsonPrimitive = string | number | boolean | null;
export type JsonValue =
  | JsonPrimitive
  | JsonValue[]
  | { [key: string]: JsonValue };

export interface ReplayFrame {
  tick: number;
  input: JsonValue;
  state: JsonValue;
  events: JsonValue[];
  previousHash: string;
  hash: string;
}

export interface Replay {
  format: "desync-lens/replay@1";
  meta: {
    name: string;
    seed: JsonValue;
    adapter: string;
    createdAt: string;
    [key: string]: JsonValue;
  };
  initial: { state: JsonValue; hash: string };
  frames: ReplayFrame[];
  finalHash: string;
}

export interface CompareConfig {
  ignore?: string[];
  numericTolerance?: { absolute?: number; relative?: number };
  tolerances?: Array<{
    path: string;
    absolute?: number;
    relative?: number;
  }>;
  maxDiffsPerScope?: number;
  maxDivergentTicks?: number;
}

export interface AdapterContext {
  seed: string | number;
  random(): number;
  randomInt(minimum: number, maximum: number): number;
}

export interface StepContext extends AdapterContext {
  state: JsonValue;
  input: JsonValue;
  tick: number;
}

export interface ReplayAdapter {
  name?: string;
  version?: string;
  neutralInput?: JsonValue | ((context: { tick: number }) => JsonValue);
  create(context: AdapterContext): JsonValue | Promise<JsonValue>;
  step(
    context: StepContext,
  ):
    | JsonValue
    | { state: JsonValue; events?: JsonValue[] }
    | Promise<JsonValue | { state: JsonValue; events?: JsonValue[] }>;
  serialize?(state: unknown): JsonValue | Promise<JsonValue>;
}

export class ReplayRecorder {
  constructor(options: {
    initialState: JsonValue;
    name?: string;
    seed?: JsonValue;
    adapter?: string;
    createdAt?: string;
    metadata?: Record<string, JsonValue>;
  });
  record(frame: {
    tick: number;
    input: JsonValue;
    state: JsonValue;
    events?: JsonValue[];
  }): string;
  finish(): Replay;
}

export class DesyncLensError extends Error {
  code: string;
  details?: unknown;
}

export const EXIT_CODES: Readonly<{
  OK: 0;
  DESYNC: 2;
  INVALID_REPLAY: 3;
  USAGE: 64;
  INTERNAL: 70;
}>;

export const REPLAY_FORMAT: "desync-lens/replay@1";
export const DEFAULT_COMPARE_CONFIG: Readonly<Required<CompareConfig>>;

export function canonicalize(value: JsonValue): string;
export function cloneJson<T extends JsonValue>(value: T): T;
export function jsonEqual(left: JsonValue, right: JsonValue): boolean;
export function sha256(value: string | JsonValue | Uint8Array): string;
export function validateReplay(
  replay: unknown,
  options?: { verifyHashes?: boolean },
): {
  ok: boolean;
  errors: Array<{ code: string; path: string; message: string }>;
  frameCount: number;
  finalHash?: string;
};
export function compareReplays(
  baseline: Replay,
  candidate: Replay,
  config?: CompareConfig,
): {
  format: "desync-lens/comparison@1";
  match: boolean;
  summary: {
    firstDivergenceTick: number | null;
    divergentTicks: number;
    differenceCount: number;
  };
  [key: string]: unknown;
};
export function compareReplayFiles(
  baselinePath: string,
  candidatePath: string,
  config?: CompareConfig,
): Promise<ReturnType<typeof compareReplays>>;
export function runAdapter(options: {
  adapter: ReplayAdapter;
  inputs: JsonValue[];
  seed?: string | number;
  name?: string;
  createdAt?: string;
  metadata?: Record<string, JsonValue>;
}): Promise<Replay>;
export function generateHtmlReport(
  comparison: ReturnType<typeof compareReplays>,
  options?: { title?: string; sourceLabel?: string },
): string;
export function runDemo(outputDirectory?: string): Promise<unknown>;

import { describe } from "../commands.ts"
import { pendingSummary } from "../run/describe.ts"
import { loadPlan, loadSegments, runArgv } from "../run/session.ts"
import { loadState, saveState } from "../state.ts"
import type { CommandResult, State } from "../state.ts"
import { HttpError } from "./guard.ts"

const MAX_ARGS = 8

export interface Snapshot {
  state: State
  /** The same text `session status` prints. */
  status: string
  /** What saving the pending attempt would change, or null when none waits. */
  attempt: string | null
}

/** Where the dashboard keeps live state and splits files. */
export interface Dirs {
  stateDir: string
  splitsDir: string
}

export interface CommandRequest {
  /** The words that would follow `npm run session --`. */
  argv: string[]
  /** For `task done|undo|rm <n>`: the text the page shows at that number. */
  expect?: string
}

export type CommandResponse = Snapshot & { message: string }

function snap(state: State): Snapshot {
  const pending = state.run.pending
  return { state, status: describe(state), attempt: pending && pendingSummary(pending) }
}

export function snapshot(stateDir: string): Snapshot {
  return snap(loadState(stateDir))
}

function saved({ state, message }: CommandResult, stateDir: string): CommandResponse {
  return { ...snap(saveState(state, stateDir)), message }
}

export function parseRequest(raw: string): CommandRequest {
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw new HttpError(400, "Body is not valid JSON.")
  }
  const { argv, expect } = (body ?? {}) as Record<string, unknown>
  if (
    !Array.isArray(argv) ||
    argv.length === 0 ||
    argv.length > MAX_ARGS ||
    !argv.every((word) => typeof word === "string")
  ) {
    throw new HttpError(400, `Expected "argv" with 1 to ${MAX_ARGS} strings.`)
  }
  if (expect !== undefined && typeof expect !== "string") {
    throw new HttpError(400, `Expected "expect" to be a string.`)
  }
  return { argv, expect }
}

/** Runs one session command through the CLI's reducer and saves the result. */
export function runCommand(
  { argv, expect }: CommandRequest,
  { stateDir, splitsDir }: Dirs,
): CommandResponse {
  const current = loadState(stateDir)
  // The terminal can renumber segments between two refreshes of the page.
  if (expect !== undefined && current.segments[Number(argv[2]) - 1]?.name !== expect) {
    throw new HttpError(409, "The task list changed. Check it and try again.")
  }
  const result = runArgv(current, argv, splitsDir)
  if (argv[0] === "status") return { ...snap(result.state), message: result.message }
  return saved(result, stateDir)
}

/**
 * Loads a plan file's text, posted as is by the dashboard's Load plan control.
 * `name` is the picked file's name, which names its splits file.
 */
export function runPlan(raw: string, name: string | null, dirs: Dirs): CommandResponse {
  const result = loadPlan(loadState(dirs.stateDir), raw, name, dirs.splitsDir)
  return saved(result, dirs.stateDir)
}

/** Replaces the segments from a posted file: a JSON list, or a plan's segments. */
export function runSegments(
  raw: string,
  name: string | null,
  dirs: Dirs,
): CommandResponse {
  const result = loadSegments(loadState(dirs.stateDir), raw, name, dirs.splitsDir)
  return saved(result, dirs.stateDir)
}

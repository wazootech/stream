import { parseId, parseSegments, planFields } from "./plan.ts"
import { keepPending } from "./run/attempt.ts"
import { UsageError } from "./state.ts"
import type { CommandResult, State } from "./state.ts"

/** The segments in a file, and the plan's splits file name if it sets one. */
export interface SegmentList {
  segments: string[]
  id?: string
}

/**
 * Reads the segments out of a file: either a JSON list of segments, or a session plan,
 * whose goal, title, and timer are ignored.
 */
export function parseSegmentList(raw: string): SegmentList {
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw new UsageError("Tasks: the file is not valid JSON.")
  }
  if (Array.isArray(body)) return { segments: parseSegments(body) }
  const fields = planFields(raw)
  if (fields.segments === undefined)
    throw new UsageError(`Tasks: the file has no "segments".`)
  const id = parseId(fields.id)
  return id === undefined
    ? { segments: parseSegments(fields.segments) }
    : { segments: parseSegments(fields.segments), id }
}

/**
 * Replaces the segment list and stops the splits. Goal, title, and timer stay. Like
 * a reset, a running attempt ends and waits to be saved. `id` names the splits file.
 */
export function applySegments(
  state: State,
  list: string[],
  id: string | null = null,
  now = Date.now(),
): CommandResult {
  const segments = list.map((name) => ({ name, done: false, ms: 0 }))
  const count = list.length === 1 ? "1 task" : `${list.length} tasks`
  const run = { id, started: null, comparison: null, pending: keepPending(state, now) }
  return {
    state: { ...state, segments, splitFrom: null, run },
    message: `Loaded ${count}.`,
  }
}

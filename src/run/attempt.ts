import { credit, currentIndex } from "../splits.ts"
import type { State, Segment } from "../state.ts"
import { attemptSplits, outcome } from "./times.ts"
import type { PendingAttempt } from "./types.ts"

/** Whether an attempt is being run right now. */
export const running = (state: State): boolean => state.run.started !== null

/** Starts an attempt at the first `task start` of a route that has a splits file name. */
export function beginAttempt(state: State, now: number): State {
  if (state.run.id === null || running(state)) return state
  return { ...state, run: { ...state.run, started: now } }
}

/** Checking off segment `i` in a run skips every open segment before it, as LiveSplit does. */
export function skipBefore(segments: Segment[], i: number): Segment[] {
  return segments.map((t, j) =>
    j < i && !t.done ? { ...t, done: true, skipped: true } : t,
  )
}

/**
 * Ends the running attempt, finished when no segment is left open, and keeps it as
 * pending until it is saved or discarded. The running split is credited first.
 */
export function endAttempt(state: State, now: number): State {
  const { id, started, comparison } = state.run
  if (started === null || id === null) return state
  const segments = credit(state, currentIndex(state.segments), now)
  const splits = attemptSplits(segments)
  const finished = segments.length > 0 && currentIndex(segments) < 0
  const ms = finished ? (splits.at(-1) ?? null) : null
  const total = segments.reduce((sum, t) => sum + t.ms, 0)
  const names = segments.map((t) => t.name)
  const pending: PendingAttempt = {
    id,
    started,
    ended: now,
    ms,
    pauseMs: Math.max(0, now - started - total),
    names,
    splits,
    ...outcome(comparison, names, splits, ms),
  }
  return {
    ...state,
    segments,
    splitFrom: null,
    run: { ...state.run, started: null, pending },
  }
}

/** The last segment checked off in the run, or -1. */
export function lastSplit(segments: Segment[]): number {
  return segments.findLastIndex((t) => t.done && !t.skipped)
}

/** Ends any running attempt as a reset, for commands that replace the route. */
export function keepPending(state: State, now: number): PendingAttempt | null {
  return endAttempt(state, now).run.pending
}

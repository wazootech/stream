import { parseIndex, requireText } from "../args.ts"
import {
  beginAttempt,
  endAttempt,
  lastSplit,
  running,
  skipBefore,
} from "../run/attempt.ts"
import { credit, currentIndex, formatSplit } from "../splits.ts"
import { UsageError } from "../state.ts"
import type { CommandResult, State, Segment } from "../state.ts"

/** Keeps the clock running only while there is a segment left to time. */
function withSegments(
  state: State,
  segments: Segment[],
  splitFrom: number | null,
): State {
  return {
    ...state,
    segments,
    splitFrom: currentIndex(segments) < 0 ? null : splitFrom,
  }
}

function start(state: State, now: number): CommandResult {
  const current = state.segments[currentIndex(state.segments)]
  if (!current) return { state, message: "Nothing left to time." }
  if (state.splitFrom !== null) return { state, message: "Already timing." }
  const next = beginAttempt({ ...state, splitFrom: now }, now)
  if (running(next) && !running(state) && state.run.pending) {
    throw new UsageError(
      "Save or discard the last attempt first: splits save | splits discard.",
    )
  }
  return { state: next, message: `Timing: ${current.name}` }
}

function pause(state: State, now: number): CommandResult {
  if (state.splitFrom === null) return { state, message: "Not timing." }
  const segments = credit(state, currentIndex(state.segments), now)
  return { state: { ...state, segments, splitFrom: null }, message: "Splits paused." }
}

/**
 * `task done <n>` splits: the time since the last split goes to that segment. In a
 * run, open segments before it are skipped, and checking off the last one finishes it.
 */
function done(state: State, i: number, now: number): CommandResult {
  const { name } = state.segments[i]
  if (state.segments[i].done) return { state, message: `Already done: ${name}` }
  const marked = running(state) ? skipBefore(state.segments, i) : state.segments
  const segments = credit({ ...state, segments: marked }, i, now).map((t, j) =>
    j === i ? { ...t, done: true } : t,
  )
  const next = withSegments(state, segments, state.splitFrom === null ? null : now)
  const took = segments[i].ms > 0 ? ` (${formatSplit(segments[i].ms)})` : ""
  const finished = running(state) && currentIndex(segments) < 0
  return {
    state: finished ? endAttempt(next, now) : next,
    message: `Done: ${name}${took}${finished ? ". Run finished: save or discard it." : ""}`,
  }
}

/** Reopens a segment. Undoing the last split of a run gives it the running segment's time. */
function reopen(state: State, segments: Segment[], i: number): Segment[] {
  const current = currentIndex(state.segments)
  const undoSplit = running(state) && current >= 0 && i === lastSplit(state.segments)
  return segments.map((t, j) => {
    if (undoSplit && j === current) return { ...t, ms: 0 }
    if (j !== i) return t
    const { skipped: _, ...rest } = t
    return { ...rest, done: false, ms: t.ms + (undoSplit ? segments[current].ms : 0) }
  })
}

/** Reopens or removes a segment, after crediting the running time where it was spent. */
function reorder(state: State, sub: "undo" | "rm", i: number, now: number) {
  const banked = credit(state, currentIndex(state.segments), now)
  const segments =
    sub === "rm" ? banked.filter((_, j) => j !== i) : reopen(state, banked, i)
  const splitFrom = state.splitFrom === null ? null : now
  const verb = sub === "rm" ? "Removed" : "Reopened"
  return {
    state: withSegments(state, segments, splitFrom),
    message: `${verb}: ${state.segments[i].name}`,
  }
}

/** `task add|start|pause|done|undo|rm|clear`. */
export function segmentCommand(
  state: State,
  [sub, ...args]: string[],
  now: number,
): CommandResult {
  switch (sub) {
    case "add": {
      const name = requireText(args, "task text")
      const segments = [...state.segments, { name, done: false, ms: 0 }]
      return {
        state: { ...state, segments },
        message: `Added task ${segments.length}: ${name}`,
      }
    }
    case "start":
      return start(state, now)
    case "pause":
      return pause(state, now)
    case "done":
      return done(state, parseIndex(args[0], state.segments.length), now)
    case "undo":
    case "rm":
      return reorder(state, sub, parseIndex(args[0], state.segments.length), now)
    case "clear":
      // Clearing the route mid-run counts as a reset, so the attempt is kept.
      return {
        state: withSegments(endAttempt(state, now), [], null),
        message: "Cleared tasks.",
      }
    default:
      throw new UsageError(
        "Usage: task add <text> | start | pause | done <n> | undo <n> | rm <n> | clear",
      )
  }
}

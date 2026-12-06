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
import type { CommandResult, State, Task } from "../state.ts"

/** Keeps the clock running only while there is a task left to time. */
function withTasks(state: State, tasks: Task[], splitFrom: number | null): State {
  return { ...state, tasks, splitFrom: currentIndex(tasks) < 0 ? null : splitFrom }
}

function start(state: State, now: number): CommandResult {
  const current = state.tasks[currentIndex(state.tasks)]
  if (!current) return { state, message: "Nothing left to time." }
  if (state.splitFrom !== null) return { state, message: "Already timing." }
  const next = beginAttempt({ ...state, splitFrom: now }, now)
  if (running(next) && !running(state) && state.run.pending) {
    throw new UsageError(
      "Save or discard the last attempt first: splits save | splits discard.",
    )
  }
  return { state: next, message: `Timing: ${current.text}` }
}

function pause(state: State, now: number): CommandResult {
  if (state.splitFrom === null) return { state, message: "Not timing." }
  const tasks = credit(state, currentIndex(state.tasks), now)
  return { state: { ...state, tasks, splitFrom: null }, message: "Splits paused." }
}

/**
 * `task done <n>` splits: the time since the last split goes to that task. In a
 * run, open tasks before it are skipped, and checking off the last one finishes it.
 */
function done(state: State, i: number, now: number): CommandResult {
  const { text } = state.tasks[i]
  if (state.tasks[i].done) return { state, message: `Already done: ${text}` }
  const marked = running(state) ? skipBefore(state.tasks, i) : state.tasks
  const tasks = credit({ ...state, tasks: marked }, i, now).map((t, j) =>
    j === i ? { ...t, done: true } : t,
  )
  const next = withTasks(state, tasks, state.splitFrom === null ? null : now)
  const took = tasks[i].ms > 0 ? ` (${formatSplit(tasks[i].ms)})` : ""
  const finished = running(state) && currentIndex(tasks) < 0
  return {
    state: finished ? endAttempt(next, now) : next,
    message: `Done: ${text}${took}${finished ? ". Run finished: save or discard it." : ""}`,
  }
}

/** Reopens a task. Undoing the last split of a run gives it the running segment's time. */
function reopen(state: State, tasks: Task[], i: number): Task[] {
  const current = currentIndex(state.tasks)
  const undoSplit = running(state) && current >= 0 && i === lastSplit(state.tasks)
  return tasks.map((t, j) => {
    if (undoSplit && j === current) return { ...t, ms: 0 }
    if (j !== i) return t
    const { skipped: _, ...rest } = t
    return { ...rest, done: false, ms: t.ms + (undoSplit ? tasks[current].ms : 0) }
  })
}

/** Reopens or removes a task, after crediting the running time where it was spent. */
function reorder(state: State, sub: "undo" | "rm", i: number, now: number) {
  const banked = credit(state, currentIndex(state.tasks), now)
  const tasks =
    sub === "rm" ? banked.filter((_, j) => j !== i) : reopen(state, banked, i)
  const splitFrom = state.splitFrom === null ? null : now
  const verb = sub === "rm" ? "Removed" : "Reopened"
  return {
    state: withTasks(state, tasks, splitFrom),
    message: `${verb}: ${state.tasks[i].text}`,
  }
}

/** `task add|start|pause|done|undo|rm|clear`. */
export function taskCommand(
  state: State,
  [sub, ...args]: string[],
  now: number,
): CommandResult {
  switch (sub) {
    case "add": {
      const text = requireText(args, "task text")
      const tasks = [...state.tasks, { text, done: false, ms: 0 }]
      return {
        state: { ...state, tasks },
        message: `Added task ${tasks.length}: ${text}`,
      }
    }
    case "start":
      return start(state, now)
    case "pause":
      return pause(state, now)
    case "done":
      return done(state, parseIndex(args[0], state.tasks.length), now)
    case "undo":
    case "rm":
      return reorder(state, sub, parseIndex(args[0], state.tasks.length), now)
    case "clear":
      // Clearing the route mid-run counts as a reset, so the attempt is kept.
      return {
        state: withTasks(endAttempt(state, now), [], null),
        message: "Cleared tasks.",
      }
    default:
      throw new UsageError(
        "Usage: task add <text> | start | pause | done <n> | undo <n> | rm <n> | clear",
      )
  }
}

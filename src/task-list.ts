import { parseId, parseTasks, planFields } from "./plan.ts"
import { keepPending } from "./run/attempt.ts"
import { UsageError } from "./state.ts"
import type { CommandResult, State } from "./state.ts"

/** The tasks in a file, and the plan's splits file name if it sets one. */
export interface TaskList {
  tasks: string[]
  id?: string
}

/**
 * Reads the tasks out of a file: either a JSON list of tasks, or a session plan,
 * whose goal, title, and timer are ignored.
 */
export function parseTaskList(raw: string): TaskList {
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw new UsageError("Tasks: the file is not valid JSON.")
  }
  if (Array.isArray(body)) return { tasks: parseTasks(body) }
  const fields = planFields(raw)
  if (fields.tasks === undefined)
    throw new UsageError(`Tasks: the file has no "tasks".`)
  const id = parseId(fields.id)
  return id === undefined
    ? { tasks: parseTasks(fields.tasks) }
    : { tasks: parseTasks(fields.tasks), id }
}

/**
 * Replaces the task list and stops the splits. Goal, title, and timer stay. Like
 * a reset, a running attempt ends and waits to be saved. `id` names the splits file.
 */
export function applyTasks(
  state: State,
  list: string[],
  id: string | null = null,
  now = Date.now(),
): CommandResult {
  const tasks = list.map((text) => ({ text, done: false, ms: 0 }))
  const count = list.length === 1 ? "1 task" : `${list.length} tasks`
  const run = { id, started: null, comparison: null, pending: keepPending(state, now) }
  return {
    state: { ...state, tasks, splitFrom: null, run },
    message: `Loaded ${count}.`,
  }
}

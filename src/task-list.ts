import { parseTasks, planFields } from "./plan.ts"
import { UsageError } from "./state.ts"
import type { CommandResult, State } from "./state.ts"

/**
 * Reads the tasks out of a file: either a JSON list of task texts, or a session
 * plan, whose goal, title, and timer are ignored.
 */
export function parseTaskList(raw: string): string[] {
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw new UsageError("Tasks: the file is not valid JSON.")
  }
  if (Array.isArray(body)) return parseTasks(body)
  const fields = planFields(raw)
  if (fields.tasks === undefined)
    throw new UsageError(`Tasks: the file has no "tasks".`)
  return parseTasks(fields.tasks)
}

/** Replaces the task list and stops the splits. Goal, title, and timer stay. */
export function applyTasks(state: State, list: string[]): CommandResult {
  const tasks = list.map((text) => ({ text, done: false, ms: 0 }))
  const count = list.length === 1 ? "1 task" : `${list.length} tasks`
  return { state: { ...state, tasks, splitFrom: null }, message: `Loaded ${count}.` }
}

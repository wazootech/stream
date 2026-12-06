import { timerCommand } from "./commands/timer.ts"
import { defaultState, UsageError } from "./state.ts"
import type { CommandResult, State } from "./state.ts"

/** A session written ahead of time. `sessions/session.schema.json` describes the file. */
export interface SessionPlan {
  /** Replaces the stream title. Left out, the current title stays. */
  title?: string
  goal: string
  tasks: string[]
  /** A countdown to start as the plan loads. */
  timer?: PlanTimer
}

export interface PlanTimer {
  minutes: number
  /** Shown next to the clock. Defaults to "Focus". */
  label?: string
}

/** Limits that keep a plan inside the dashboard's request-size cap. */
export const PLAN_LIMITS = { tasks: 30, taskText: 80, text: 200, minutes: 1440 }

const KEYS = new Set(["$schema", "title", "goal", "tasks", "timer"])

function text(value: unknown, what: string, max: number): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new UsageError(`Plan: "${what}" must be non-empty text.`)
  }
  if (value.length > max) {
    throw new UsageError(`Plan: "${what}" is longer than ${max} characters.`)
  }
  return value.trim()
}

/** Checks a list of task texts against the plan limits. */
export function parseTasks(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > PLAN_LIMITS.tasks) {
    throw new UsageError(`Plan: "tasks" must be a list of up to ${PLAN_LIMITS.tasks}.`)
  }
  return value.map((task, i) => text(task, `tasks[${i}]`, PLAN_LIMITS.taskText))
}

function timer(value: unknown): PlanTimer {
  const { minutes, label, ...rest } = (value ?? {}) as Record<string, unknown>
  const valid =
    typeof value === "object" &&
    Object.keys(rest).length === 0 &&
    typeof minutes === "number" &&
    minutes > 0 &&
    minutes <= PLAN_LIMITS.minutes
  if (!valid) {
    throw new UsageError(
      `Plan: "timer" needs "minutes" from above 0 to ${PLAN_LIMITS.minutes}, and an optional "label".`,
    )
  }
  return label === undefined
    ? { minutes }
    : { minutes, label: text(label, "timer.label", PLAN_LIMITS.text) }
}

/** Parses a plan file's text into its fields, refusing anything but a plan object. */
export function planFields(raw: string): Record<string, unknown> {
  let body: unknown
  try {
    body = JSON.parse(raw)
  } catch {
    throw new UsageError("Plan: the file is not valid JSON.")
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new UsageError("Plan: expected a JSON object.")
  }
  const fields = body as Record<string, unknown>
  const unknown = Object.keys(fields).filter((key) => !KEYS.has(key))
  if (unknown.length > 0) throw new UsageError(`Plan: unknown key "${unknown[0]}".`)
  return fields
}

/** Checks a plan file's text. Unknown keys are refused, so a typo can't pass silently. */
export function parsePlan(raw: string): SessionPlan {
  const fields = planFields(raw)
  const plan: SessionPlan = {
    goal: text(fields.goal, "goal", PLAN_LIMITS.text),
    tasks: parseTasks(fields.tasks ?? []),
  }
  if (fields.title !== undefined)
    plan.title = text(fields.title, "title", PLAN_LIMITS.text)
  if (fields.timer !== undefined) plan.timer = timer(fields.timer)
  return plan
}

/** Resets the session like `reset`, then applies the plan. */
export function applyPlan(
  state: State,
  plan: SessionPlan,
  now = Date.now(),
): CommandResult {
  const fresh: State = {
    ...defaultState(),
    title: plan.title ?? state.title,
    goal: plan.goal,
    tasks: plan.tasks.map((task) => ({ text: task, done: false, ms: 0 })),
    updatedAt: now,
  }
  const timed = plan.timer
    ? timerCommand(fresh, [String(plan.timer.minutes), plan.timer.label ?? ""], now)
        .state
    : fresh
  const count = plan.tasks.length === 1 ? "1 task" : `${plan.tasks.length} tasks`
  return { state: timed, message: `Loaded plan: ${plan.goal} (${count})` }
}

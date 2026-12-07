import { timerCommand } from "./commands/timer.ts"
import { keepPending } from "./run/attempt.ts"
import { ID_PATTERN } from "./run/id.ts"
import { defaultRun } from "./run/types.ts"
import { defaultState, UsageError } from "./state.ts"
import type { CommandResult, State } from "./state.ts"

/** A session written ahead of time. `sessions/session.schema.json` describes the file. */
export interface SessionPlan {
  /** Replaces the stream title. Left out, the current title stays. */
  title?: string
  goal: string
  /** Segment names, in order. The file may give each as text or as `{ "name": ... }`. */
  segments: string[]
  /** Names the splits file, `splits/<id>.splits.json`. Defaults to the file name. */
  id?: string
  /** A countdown to start as the plan loads. */
  timer?: PlanTimer
}

export interface PlanTimer {
  minutes: number
  /** Shown next to the clock. Defaults to "Focus". */
  label?: string
}

/** Limits that keep a plan inside the dashboard's request-size cap. */
export const PLAN_LIMITS = { segments: 30, segmentName: 80, text: 200, minutes: 1440 }

const KEYS = new Set(["$schema", "id", "title", "goal", "segments", "timer"])

function text(value: unknown, what: string, max: number): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new UsageError(`Plan: "${what}" must be non-empty text.`)
  }
  if (value.length > max) {
    throw new UsageError(`Plan: "${what}" is longer than ${max} characters.`)
  }
  return value.trim()
}

/** A segment is its name as text, or an object `{ "name": ... }`. */
function segmentName(segment: unknown, i: number): string {
  if (typeof segment !== "object" || segment === null || Array.isArray(segment)) {
    return text(segment, `segments[${i}]`, PLAN_LIMITS.segmentName)
  }
  const { name, ...rest } = segment as Record<string, unknown>
  const extra = Object.keys(rest)[0]
  if (extra !== undefined)
    throw new UsageError(`Plan: unknown key "segments[${i}].${extra}".`)
  return text(name, `segments[${i}].name`, PLAN_LIMITS.segmentName)
}

/** Checks a list of segments against the plan limits and returns their names. */
export function parseSegments(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > PLAN_LIMITS.segments) {
    throw new UsageError(
      `Plan: "segments" must be a list of up to ${PLAN_LIMITS.segments}.`,
    )
  }
  return value.map(segmentName)
}

/** Checks a plan's optional `id`, which names its splits file. */
export function parseId(value: unknown): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== "string" || !ID_PATTERN.test(value)) {
    throw new UsageError(
      `Plan: "id" must be 1 to 64 letters, digits, dots, dashes, or underscores, starting with a letter or digit.`,
    )
  }
  return value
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
    segments: parseSegments(fields.segments ?? []),
  }
  if (fields.title !== undefined)
    plan.title = text(fields.title, "title", PLAN_LIMITS.text)
  if (fields.timer !== undefined) plan.timer = timer(fields.timer)
  const id = parseId(fields.id)
  if (id !== undefined) plan.id = id
  return plan
}

/**
 * Resets the session like `reset`, then applies the plan. A running attempt ends
 * as a reset and waits to be saved. `plan.id` names the splits file.
 */
export function applyPlan(
  state: State,
  plan: SessionPlan,
  now = Date.now(),
): CommandResult {
  const fresh: State = {
    ...defaultState(),
    title: plan.title ?? state.title,
    goal: plan.goal,
    segments: plan.segments.map((segment) => ({ name: segment, done: false, ms: 0 })),
    run: { ...defaultRun(), id: plan.id ?? null, pending: keepPending(state, now) },
    updatedAt: now,
  }
  const timed = plan.timer
    ? timerCommand(fresh, [String(plan.timer.minutes), plan.timer.label ?? ""], now)
        .state
    : fresh
  const count = plan.segments.length === 1 ? "1 task" : `${plan.segments.length} tasks`
  return { state: timed, message: `Loaded plan: ${plan.goal} (${count})` }
}

import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { applyPlan, parsePlan, PLAN_LIMITS } from "./plan.ts"
import { defaultState, UsageError } from "./state.ts"

const sessionsDir = join(import.meta.dirname, "..", "sessions")
const plan = (body: unknown) => parsePlan(JSON.stringify(body))

test("a plan resets the session, then sets goal, segments, and timer", () => {
  const before = {
    ...defaultState(),
    title: "Kept",
    segments: [{ name: "old", done: true, ms: 9 }],
  }
  const { state, message } = applyPlan(
    before,
    plan({ goal: "Beat World 5", segments: ["5-1", "5-2"], timer: { minutes: 2 } }),
    1000,
  )
  assert.equal(state.title, "Kept")
  assert.equal(state.goal, "Beat World 5")
  assert.deepEqual(state.segments, [
    { name: "5-1", done: false, ms: 0 },
    { name: "5-2", done: false, ms: 0 },
  ])
  assert.equal(state.splitFrom, null)
  assert.deepEqual(state.timer, {
    label: "Focus",
    endsAt: 121_000,
    durationMs: 120_000,
  })
  assert.equal(message, "Loaded plan: Beat World 5 (2 tasks)")
})

test("segments may be objects with a name or plain text, and a plan may set an id", () => {
  const parsed = plan({
    id: "nsmb-w5",
    goal: "Beat World 5",
    segments: [{ name: "5-1" }, { name: " 5-2 " }, "5-Castle"],
  })
  assert.deepEqual(parsed.segments, ["5-1", "5-2", "5-Castle"])
  assert.equal(parsed.id, "nsmb-w5")
  assert.equal(applyPlan(defaultState(), parsed).state.run.id, "nsmb-w5")
})

test("a plan's title and timer label are used when given", () => {
  const { state } = applyPlan(
    defaultState(),
    plan({ title: "Late Night", goal: "g", timer: { minutes: 1, label: "Block 1" } }),
  )
  assert.equal(state.title, "Late Night")
  assert.equal(state.timer?.label, "Block 1")
  assert.deepEqual(state.segments, [])
})

test("bad plans are refused with a reason", () => {
  const bad: [unknown, RegExp][] = [
    ["not json", /not valid JSON/],
    [[], /JSON object/],
    [{ segments: [] }, /"goal"/],
    [{ goal: "g", segment: [] }, /unknown key "segment"/],
    [{ goal: "g", tasks: ["a"] }, /unknown key "tasks"/],
    [{ goal: "g", segments: "one" }, /"segments"/],
    [{ goal: "g", segments: [""] }, /segments\[0\]/],
    [{ goal: "g", segments: ["x".repeat(PLAN_LIMITS.segmentName + 1)] }, /longer than/],
    [{ goal: "g", segments: Array(PLAN_LIMITS.segments + 1).fill("t") }, /up to/],
    [{ goal: "g", timer: { minutes: 0 } }, /"timer"/],
    [{ goal: "g", timer: { minutes: 5, colour: "red" } }, /"timer"/],
    [{ goal: "g", segments: [{ title: "5-1" }] }, /unknown key "segments\[0\]\.title"/],
    [{ goal: "g", segments: [{ name: "" }] }, /segments\[0\]\.name/],
    [{ goal: "g", segments: [["5-1"]] }, /segments\[0\]/],
    [{ goal: "g", id: "../escape" }, /"id"/],
    [{ goal: "g", id: "" }, /"id"/],
  ]
  for (const [body, reason] of bad) {
    const raw = typeof body === "string" ? body : JSON.stringify(body)
    assert.throws(
      () => parsePlan(raw),
      (e) => e instanceof UsageError && reason.test(e.message),
      raw,
    )
  }
})

test("every plan in sessions/ loads, and the schema allows the same keys", () => {
  const files = readdirSync(sessionsDir).filter(
    (f) => f.endsWith(".json") && f !== "session.schema.json",
  )
  assert.ok(files.length > 0)
  for (const file of files) parsePlan(readFileSync(join(sessionsDir, file), "utf8"))

  const schema = JSON.parse(
    readFileSync(join(sessionsDir, "session.schema.json"), "utf8"),
  )
  assert.deepEqual(Object.keys(schema.properties).sort(), [
    "$schema",
    "goal",
    "id",
    "segments",
    "timer",
    "title",
  ])
  assert.equal(schema.$defs.segments.maxItems, PLAN_LIMITS.segments)
  assert.equal(schema.$defs.segmentName.maxLength, PLAN_LIMITS.segmentName)
  assert.equal(schema.properties.goal.maxLength, PLAN_LIMITS.text)
  assert.equal(schema.properties.timer.properties.minutes.maximum, PLAN_LIMITS.minutes)
})

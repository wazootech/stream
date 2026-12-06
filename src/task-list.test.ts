import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { defaultState, UsageError } from "./state.ts"
import { applyTasks, parseTaskList } from "./task-list.ts"

test("a task file is a JSON list, or a plan whose other fields are ignored", () => {
  assert.deepEqual(parseTaskList('["5-1", " 5-2 "]'), { tasks: ["5-1", "5-2"] })
  assert.deepEqual(
    parseTaskList('{"goal": "g", "tasks": ["a"], "timer": {"minutes": 1}}'),
    { tasks: ["a"] },
  )
  assert.deepEqual(parseTaskList('{"tasks": []}'), { tasks: [] })
  const plan = readFileSync(
    join(import.meta.dirname, "..", "sessions", "public-test.json"),
    "utf8",
  )
  assert.equal(parseTaskList(plan).tasks.length, 8)
})

test("bad task files are refused with a reason", () => {
  const bad: [string, RegExp][] = [
    ["nope", /not valid JSON/],
    ['{"goal": "g"}', /no "tasks"/],
    ['{"taks": []}', /unknown key "taks"/],
    ["[1]", /tasks\[0\]/],
    ['"one"', /JSON object/],
  ]
  for (const [raw, reason] of bad) {
    assert.throws(
      () => parseTaskList(raw),
      (e) => e instanceof UsageError && reason.test(e.message),
      raw,
    )
  }
})

test("loading tasks replaces them and stops the splits, keeping goal and timer", () => {
  const timer = { label: "Focus", endsAt: 9, durationMs: 9 }
  const before = {
    ...defaultState(),
    goal: "Keep",
    timer,
    splitFrom: 5,
    tasks: [{ text: "old", done: true, ms: 3 }],
  }
  const { state, message } = applyTasks(before, ["new"])
  assert.deepEqual(state.tasks, [{ text: "new", done: false, ms: 0 }])
  assert.equal(state.splitFrom, null)
  assert.equal(state.goal, "Keep")
  assert.deepEqual(state.timer, timer)
  assert.equal(message, "Loaded 1 task.")
})

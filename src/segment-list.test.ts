import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { defaultState, UsageError } from "./state.ts"
import { applySegments, parseSegmentList } from "./segment-list.ts"

test("a segment file is a JSON list, or a plan whose other fields are ignored", () => {
  assert.deepEqual(parseSegmentList('["5-1", " 5-2 "]'), { segments: ["5-1", "5-2"] })
  assert.deepEqual(
    parseSegmentList('{"goal": "g", "segments": ["a"], "timer": {"minutes": 1}}'),
    { segments: ["a"] },
  )
  assert.deepEqual(parseSegmentList('{"segments": []}'), { segments: [] })
  const plan = readFileSync(
    join(import.meta.dirname, "..", "sessions", "public-test.json"),
    "utf8",
  )
  assert.equal(parseSegmentList(plan).segments.length, 8)
})

test("bad segment files are refused with a reason", () => {
  const bad: [string, RegExp][] = [
    ["nope", /not valid JSON/],
    ['{"goal": "g"}', /no "segments"/],
    ['{"taks": []}', /unknown key "taks"/],
    ["[1]", /segments\[0\]/],
    ['{"tasks": ["a"]}', /unknown key "tasks"/],
    ['"one"', /JSON object/],
  ]
  for (const [raw, reason] of bad) {
    assert.throws(
      () => parseSegmentList(raw),
      (e) => e instanceof UsageError && reason.test(e.message),
      raw,
    )
  }
})

test("loading segments replaces them and stops the splits, keeping goal and timer", () => {
  const timer = { label: "Focus", endsAt: 9, durationMs: 9 }
  const before = {
    ...defaultState(),
    goal: "Keep",
    timer,
    splitFrom: 5,
    segments: [{ name: "old", done: true, ms: 3 }],
  }
  const { state, message } = applySegments(before, ["new"])
  assert.deepEqual(state.segments, [{ name: "new", done: false, ms: 0 }])
  assert.equal(state.splitFrom, null)
  assert.equal(state.goal, "Keep")
  assert.deepEqual(state.timer, timer)
  assert.equal(message, "Loaded 1 task.")
})

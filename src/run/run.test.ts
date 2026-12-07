import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import type { TestContext } from "node:test"
import { applyCommand } from "../commands.ts"
import { applyPlan } from "../plan.ts"
import { defaultState, loadState, saveState, UsageError } from "../state.ts"
import type { State } from "../state.ts"
import { readSplits } from "./file.ts"
import { idFromFileName } from "./id.ts"
import { loadPlan, loadSegments, runArgv } from "./session.ts"

const SEC = 1000
const at = (state: State, seconds: number, ...argv: string[]) =>
  applyCommand(state, argv, seconds * SEC).state

function tempDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "stream-run-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

/** A loaded three-split route with no splits file yet. */
function route(dir: string, names = ["5-1", "5-2", "5-Castle"]): State {
  const raw = JSON.stringify({ goal: "Beat World 5", segments: names })
  return loadPlan(defaultState(), raw, "nsmb.json", dir).state
}

const save = (state: State, dir: string) => runArgv(state, ["splits", "save"], dir)

/** Runs the route: starts at 0, then checks off segment `n` at each `[n, seconds]`. */
function attempt(state: State, splits: [number, number][], resetAt?: number): State {
  let next = at(state, 0, "task", "start")
  for (const [n, seconds] of splits) next = at(next, seconds, "task", "done", String(n))
  return resetAt === undefined ? next : at(next, resetAt, "reset")
}

test("an attempt starts at the first task start and finishes at the last segment", (t) => {
  const dir = tempDir(t)
  let state = route(dir)
  assert.equal(state.run.id, "nsmb")
  state = attempt(route(dir), [
    [1, 100],
    [2, 300],
    [3, 650],
  ])
  const pending = state.run.pending
  assert.equal(state.run.started, null)
  assert.deepEqual(pending?.splits, [100_000, 300_000, 650_000])
  assert.equal(pending?.ms, 650_000)
  assert.deepEqual(pending?.golds, [0, 1, 2])
  assert.equal(pending?.pb, true)
  assert.equal(readSplits(dir, "nsmb"), null, "nothing is written before a save")

  const saved = save(state, dir)
  assert.match(saved.message, /Saved attempt 1 to splits\/nsmb\.splits\.json/)
  assert.equal(saved.state.run.pending, null)
  const file = readSplits(dir, "nsmb")
  assert.equal(file?.attempts[0].ms, 650_000)
  assert.deepEqual(
    file?.segments.map((s) => [s.name, s.pb, s.best, s.history["1"]]),
    [
      ["5-1", 100_000, 100_000, 100_000],
      ["5-2", 300_000, 200_000, 200_000],
      ["5-Castle", 650_000, 350_000, 350_000],
    ],
  )
  assert.deepEqual(saved.state.run.comparison?.[1], {
    name: "5-2",
    pb: 300_000,
    best: 200_000,
  })
})

test("a reset run saves its golds and history but never the PB", (t) => {
  const dir = tempDir(t)
  save(
    attempt(route(dir), [
      [1, 100],
      [2, 300],
      [3, 650],
    ]),
    dir,
  )
  const state = attempt(route(dir), [[1, 90]], 200)
  assert.deepEqual(state.run.pending?.golds, [0])
  assert.equal(state.run.pending?.pb, false)
  assert.equal(state.run.pending?.ms, null)
  assert.deepEqual(state.segments, [], "reset still clears the session")

  save(state, dir)
  const file = readSplits(dir, "nsmb")
  assert.equal(file?.attempts[1].ms, null)
  assert.deepEqual(
    file?.segments.map((s) => [s.pb, s.best, s.history["2"]]),
    [
      [100_000, 90_000, 90_000],
      [300_000, 200_000, undefined],
      [650_000, 350_000, undefined],
    ],
  )
})

test("only a finished run faster than the PB replaces it", (t) => {
  const dir = tempDir(t)
  save(
    attempt(route(dir), [
      [1, 100],
      [2, 300],
      [3, 650],
    ]),
    dir,
  )
  // Slower overall, but a gold on the last segment.
  save(
    attempt(route(dir), [
      [1, 200],
      [2, 400],
      [3, 700],
    ]),
    dir,
  )
  let file = readSplits(dir, "nsmb")
  assert.deepEqual(
    file?.segments.map((s) => s.pb),
    [100_000, 300_000, 650_000],
  )
  assert.deepEqual(
    file?.segments.map((s) => s.best),
    [100_000, 200_000, 300_000],
  )
  // Faster: every PB split is replaced, even ones that were slower.
  save(
    attempt(route(dir), [
      [1, 150],
      [2, 340],
      [3, 600],
    ]),
    dir,
  )
  file = readSplits(dir, "nsmb")
  assert.deepEqual(
    file?.segments.map((s) => s.pb),
    [150_000, 340_000, 600_000],
  )
  assert.equal(file?.attempts.length, 3)
})

test("an out-of-order check skips the open segments, and the time goes on", (t) => {
  const dir = tempDir(t)
  const state = attempt(route(dir), [
    [1, 100],
    [3, 400],
  ])
  assert.deepEqual(
    state.segments.map((segment) => [segment.done, segment.skipped]),
    [
      [true, undefined],
      [true, true],
      [true, undefined],
    ],
  )
  assert.deepEqual(state.run.pending?.splits, [100_000, null, 400_000])
  assert.equal(state.run.pending?.ms, 400_000)
  save(state, dir)
  const file = readSplits(dir, "nsmb")
  assert.deepEqual(
    file?.segments.map((s) => s.history["1"]),
    [100_000, null, 300_000],
  )
  assert.deepEqual(
    file?.segments.map((s) => s.pb),
    [100_000, null, 400_000],
  )
})

test("paused time counts toward no segment and is recorded on the attempt", (t) => {
  const dir = tempDir(t)
  let state = at(route(dir), 0, "task", "start")
  state = at(state, 60, "task", "pause")
  state = at(state, 360, "task", "start")
  state = at(state, 400, "task", "done", "1")
  state = at(state, 500, "reset")
  assert.deepEqual(state.run.pending?.splits, [100_000])
  assert.equal(state.run.pending?.pauseMs, 300_000)
  save(state, dir)
  assert.equal(readSplits(dir, "nsmb")?.attempts[0].pauseMs, 300_000)
})

test("undo on the last split gives it back the running segment's time", (t) => {
  let state = attempt(route(tempDir(t)), [[1, 100]])
  state = at(state, 130, "task", "undo", "1")
  state = at(state, 150, "task", "done", "1")
  assert.deepEqual(
    state.segments.map((segment) => segment.ms),
    [150_000, 0, 0],
  )
})

test("names that no longer match the splits file warn and refuse to save", (t) => {
  const dir = tempDir(t)
  save(
    attempt(route(dir), [
      [1, 100],
      [2, 300],
      [3, 650],
    ]),
    dir,
  )
  const renamed = route(dir, ["5-1", "5-2", "Castle"])
  const state = attempt(renamed, [[1, 50]], 60)
  assert.equal(state.run.pending?.mismatch, true)
  assert.deepEqual(state.run.pending?.golds, [])
  assert.throws(
    () => save(state, dir),
    (e) => e instanceof UsageError && /don't match splits\/nsmb/.test(e.message),
  )
  assert.equal(readSplits(dir, "nsmb")?.attempts.length, 1)
  const dropped = runArgv(state, ["splits", "discard"], dir)
  assert.equal(dropped.state.run.pending, null)
})

test("a waiting attempt blocks the next one and survives a restart", (t) => {
  const dir = tempDir(t)
  const state = attempt(route(dir), [[1, 100]], 120)
  const reloaded = loadPlan(
    state,
    JSON.stringify({ goal: "g", segments: ["a"] }),
    "x",
    dir,
  )
  assert.throws(
    () => at(reloaded.state, 200, "task", "start"),
    (e) => e instanceof UsageError && /splits save \| splits discard/.test(e.message),
  )
  saveState(reloaded.state, dir)
  assert.equal(loadState(dir).run.pending?.id, "nsmb")
})

test("loading a plan or segment list mid-run ends the attempt as a reset", (t) => {
  const dir = tempDir(t)
  const running = attempt(route(dir), [[1, 100]])
  const plan = applyPlan(
    running,
    { goal: "next", segments: ["a"], id: "next" },
    150_000,
  )
  assert.deepEqual(plan.state.run.pending?.splits, [100_000])
  assert.equal(plan.state.run.pending?.id, "nsmb")
  assert.equal(plan.state.run.id, "next")
  const segments = loadSegments(running, '["a", "b"]', "other.json", dir)
  assert.equal(segments.state.run.pending?.ms, null)
  assert.equal(segments.state.run.id, "other")
})

test("segments typed by hand have no splits file, so no attempt", () => {
  let state = at(defaultState(), 0, "task", "add", "one")
  state = at(state, 0, "task", "start")
  state = at(state, 10, "task", "done", "1")
  assert.equal(state.run.pending, null)
})

test("a broken splits file loads the plan without a comparison", (t) => {
  const dir = tempDir(t)
  writeFileSync(join(dir, "nsmb.splits.json"), '{"version": 2}')
  const { state, message } = loadPlan(defaultState(), '{"goal":"g"}', "nsmb.json", dir)
  assert.equal(state.run.comparison, null)
  assert.match(message, /not a valid splits file/)
})

test("splits file names come from the plan's file name and stay paths-free", () => {
  assert.equal(idFromFileName("public-test.json"), "public-test")
  assert.equal(idFromFileName("C:\\plans\\My Run (1).json"), "My-Run-1-")
  assert.equal(idFromFileName("../../etc.json"), "etc")
  assert.equal(idFromFileName("..json"), null)
  assert.equal(idFromFileName(null), null)
})

test("a saved file has the documented shape", (t) => {
  const dir = tempDir(t)
  save(attempt(route(dir), [[1, 1]], 2), dir)
  save(attempt(route(dir), [[1, 1]], 2), dir)
  const raw = JSON.parse(readFileSync(join(dir, "nsmb.splits.json"), "utf8"))
  assert.equal(raw.$schema, "./splits.schema.json")
  assert.deepEqual(Object.keys(raw), ["$schema", "version", "attempts", "segments"])
  assert.deepEqual(Object.keys(raw.attempts[0]), [
    "id",
    "started",
    "ended",
    "ms",
    "pauseMs",
  ])
  assert.match(raw.attempts[0].started, /^\d{4}-\d\d-\d\dT/)
})

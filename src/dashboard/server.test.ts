import assert from "node:assert/strict"
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { test } from "node:test"
import { loadState, statePaths } from "../state.ts"
import { readAsset } from "./static.ts"
import { startDashboard } from "./testing.ts"

test("a command is saved for the CLI and the overlays", async (t) => {
  const { command, stateDir } = await startDashboard(t)
  const reply = await command({ argv: ["goal", "Ship the dock"] })
  assert.equal(reply.status, 200)
  const body = JSON.parse(reply.text)
  assert.equal(body.message, "Goal: Ship the dock")
  assert.match(body.status, /Goal: Ship the dock/)
  assert.equal(loadState(stateDir).goal, "Ship the dock")
  assert.match(readFileSync(statePaths(stateDir).js, "utf8"), /Ship the dock/)
})

test("every button on the page maps to a command that works", async (t) => {
  const { command, stateDir } = await startDashboard(t)
  const setup = [
    ["title", "Late Night"],
    ["timer", "25", "Block 1"],
    ["break", "5"],
    ["task", "add", "<img src=x onerror=boom>"],
    ["predict", "it builds"],
    ["music", "Artist - Title"],
  ]
  const html = readAsset("/")?.body.toString("utf8") ?? ""
  const buttons = [...html.matchAll(/<button[^>]*?data-command="([^"]+)"/g)]
  const clicks = buttons.map((match) => match[1].split(" "))
  assert.ok(clicks.some((argv) => argv[0] === "reset"))

  for (const argv of [...setup, ...clicks]) {
    // "hit" settles the prediction, so put another on air before "miss".
    if (argv[1] === "miss") await command({ argv: ["predict", "again"] })
    const reply = await command({ argv })
    assert.equal(reply.status, 200, `${argv.join(" ")}: ${reply.text}`)
  }
  assert.equal(loadState(stateDir).title, "Late Night")
})

test("state and status are readable without writing anything", async (t) => {
  const { send, command, stateDir } = await startDashboard(t)
  await command({ argv: ["goal", "read me"] })
  const before = readFileSync(statePaths(stateDir).json, "utf8")

  const reply = await send({ path: "/api/state?t=1" })
  assert.equal(JSON.parse(reply.text).state.goal, "read me")
  assert.equal((await command({ argv: ["status"] })).status, 200)
  assert.equal(readFileSync(statePaths(stateDir).json, "utf8"), before)
})

test("a segment button refuses to act on a renumbered list", async (t) => {
  const { command, stateDir } = await startDashboard(t)
  await command({ argv: ["task", "add", "first"] })
  await command({ argv: ["task", "add", "second"] })

  const rm = { argv: ["task", "rm", "1"], expect: "first" }
  assert.equal((await command(rm)).status, 200)
  assert.equal((await command(rm)).status, 409)
  assert.deepEqual(
    loadState(stateDir).segments.map((segment) => segment.name),
    ["second"],
  )
})

test("usage errors and malformed bodies are 400s that change nothing", async (t) => {
  const { command, stateDir } = await startDashboard(t)
  const bad = [
    "not json",
    "null",
    {},
    { argv: [] },
    { argv: "goal x" },
    { argv: ["goal", 5] },
    { argv: Array(9).fill("x") },
    { argv: ["goal", "x"], expect: 1 },
    { argv: ["goal"] },
    { argv: ["timer", "soon"] },
    { argv: ["frobnicate"] },
  ]
  for (const payload of bad) {
    const reply = await command(payload)
    assert.equal(reply.status, 400, JSON.stringify(payload))
    assert.ok(JSON.parse(reply.text).error)
  }
  assert.equal(loadState(stateDir).goal, "")
})

test("a broken state file is a 500 that hides details", async (t) => {
  const { send, stateDir } = await startDashboard(t)
  t.mock.method(console, "error", () => {})
  writeFileSync(statePaths(stateDir).json, "{ nope")
  const reply = await send({ path: "/api/state" })
  assert.equal(reply.status, 500)
  assert.doesNotMatch(reply.text, /nope|SyntaxError/)
})

test("a posted plan loads, and a bad one is refused without saving", async (t) => {
  const { send, host, stateDir } = await startDashboard(t)
  const post = (body: string, origin = `http://${host}`) =>
    send({
      method: "POST",
      path: "/api/plan",
      headers: { origin, "content-type": "application/json" },
      body,
    })
  const ok = await post(JSON.stringify({ goal: "Plan goal", segments: ["a", "b"] }))
  assert.equal(ok.status, 200, ok.text)
  assert.equal(JSON.parse(ok.text).message, "Loaded plan: Plan goal (2 tasks)")
  assert.deepEqual(
    loadState(stateDir).segments.map((segment) => segment.name),
    ["a", "b"],
  )

  const bad = await post(JSON.stringify({ goal: "x", oops: 1 }))
  assert.equal(bad.status, 400)
  assert.match(JSON.parse(bad.text).error, /unknown key "oops"/)
  assert.equal(loadState(stateDir).goal, "Plan goal")

  assert.equal((await post("{}", "http://evil.example")).status, 403)
})

test("posted segments replace the list and leave the goal alone", async (t) => {
  const { send, host, command, stateDir } = await startDashboard(t)
  await command({ argv: ["goal", "Stay"] })
  const reply = await send({
    method: "POST",
    path: "/api/segments",
    headers: { origin: `http://${host}`, "content-type": "application/json" },
    body: '["x", "y"]',
  })
  assert.equal(reply.status, 200, reply.text)
  assert.equal(JSON.parse(reply.text).message, "Loaded 2 tasks.")
  const state = loadState(stateDir)
  assert.equal(state.goal, "Stay")
  assert.deepEqual(
    state.segments.map((segment) => segment.name),
    ["x", "y"],
  )
})

test("a run's attempt is saved only on confirm, to the loaded plan's file", async (t) => {
  const { send, host, command, splitsDir } = await startDashboard(t)
  const plan = await send({
    method: "POST",
    path: "/api/plan?name=" + encodeURIComponent("../World 5.json"),
    headers: { origin: `http://${host}`, "content-type": "application/json" },
    body: JSON.stringify({ goal: "g", segments: [{ name: "5-1" }] }),
  })
  assert.equal(JSON.parse(plan.text).state.run.id, "World-5")
  await command({ argv: ["task", "start"] })
  const done = JSON.parse((await command({ argv: ["task", "done", "1"] })).text)
  assert.match(done.attempt, /^Finished in 0:00\. New golds: 5-1\. New PB\.$/)
  mkdirSync(splitsDir, { recursive: true })
  assert.deepEqual(readdirSync(splitsDir), [], "nothing is written before a save")

  const refused = await command({ argv: ["splits", "save"] }, { origin: "http://x" })
  assert.equal(refused.status, 403)
  const saved = JSON.parse((await command({ argv: ["splits", "save"] })).text)
  assert.equal(saved.attempt, null)
  assert.deepEqual(readdirSync(splitsDir), ["World-5.splits.json"])
})

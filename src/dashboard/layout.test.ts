import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { readAsset } from "./static.ts"

const root = join(import.meta.dirname, "..", "..")
const read = (file: string) => readFileSync(join(root, file), "utf8")
const html = read("dashboard/index.html")
const sectionIds = [...html.matchAll(/<section[^>]*data-section="([^"]+)"/g)].map(
  (m) => m[1],
)

test("every dashboard section has a unique id", () => {
  assert.equal((html.match(/<section/g) ?? []).length, sectionIds.length)
  assert.equal(new Set(sectionIds).size, sectionIds.length)
})

test("the default layout shows every section, and the schema names them all", () => {
  const layout = JSON.parse(read("dashboard/layout.json"))
  assert.deepEqual([...layout.sections].sort(), [...sectionIds].sort())
  const schema = JSON.parse(read("dashboard/layout.schema.json"))
  assert.deepEqual(
    [...schema.properties.sections.items.enum].sort(),
    [...sectionIds].sort(),
  )
})

test("a local layout file overrides the default one", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "stream-layout-"))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, "dashboard"))
  assert.equal(readAsset("/layout.json", dir), null)

  writeFileSync(join(dir, "dashboard", "layout.json"), '{"sections":["timer"]}')
  assert.match(readAsset("/layout.json", dir)!.body.toString(), /timer/)
  writeFileSync(
    join(dir, "dashboard", "layout.local.json"),
    '{"sections":["segments"]}',
  )
  const local = readAsset("/layout.json", dir)!
  assert.match(local.body.toString(), /segments/)
  assert.match(local.type, /application\/json/)
})

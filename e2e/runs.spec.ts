// Runs: attempts end in a save prompt, and splits compare against the splits file.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import type { Page } from "@playwright/test"
import type { SplitsFile } from "../src/run/types.ts"
import { expect, test } from "./fixtures.ts"

const ROUTE = ["5-1", "5-2"]

async function loadPlan(
  page: Page,
  segments: unknown[] = ROUTE.map((name) => ({ name })),
) {
  await page.locator("#plan-file").setInputFiles({
    name: "nsmb.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ goal: "Beat World 5", segments })),
  })
  await page.getByRole("button", { name: "Confirm load plan" }).click()
  await expect(page.locator("#plan-actions")).toBeHidden()
}

function writeSplits(dir: string, segments: [string, number, number][]) {
  const file: SplitsFile = {
    version: 1,
    attempts: [],
    segments: segments.map(([name, pb, best]) => ({ name, pb, best, history: {} })),
  }
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, "nsmb.splits.json"), JSON.stringify(file))
}

const readSplits = (dir: string): SplitsFile =>
  JSON.parse(readFileSync(join(dir, "nsmb.splits.json"), "utf8"))

test("a finished attempt is saved only after confirming", async ({ stream }) => {
  const page = stream.dashboard
  await loadPlan(page)
  await expect(page.locator("#run-info")).toHaveText("splits/nsmb.splits.json")
  await page.getByRole("button", { name: "Start splits" }).click()
  await page.getByRole("button", { name: "5-1", exact: true }).click()
  await page.getByRole("button", { name: "5-2", exact: true }).click()

  const prompt = page.locator("#attempt")
  await expect(prompt).toBeVisible()
  await expect(page.locator("#attempt-text")).toHaveText(
    /^Finished in 0:0\d\. New golds: 5-1, 5-2\. New PB\.$/,
  )
  expect(stream.state().run.pending?.id).toBe("nsmb")

  // The prompt comes back after the dock reloads, and a double click backs out.
  await page.reload()
  await expect(prompt).toBeVisible()
  await prompt.getByRole("button", { name: "Discard" }).dblclick()
  await expect(prompt).toBeVisible()

  await prompt.getByRole("button", { name: "Save attempt" }).click()
  await expect(prompt).toBeHidden()
  const file = readSplits(stream.splitsDir)
  expect(file.attempts).toHaveLength(1)
  expect(file.segments.map((s) => s.name)).toEqual(ROUTE)
  await expect(page.locator("#run-info")).toHaveText(/Sum of best 0:0\d/)
})

test("discarding drops the attempt without writing", async ({ stream }) => {
  const page = stream.dashboard
  await loadPlan(page, ROUTE)
  await page.getByRole("button", { name: "Start splits" }).click()
  await page.getByRole("button", { name: "5-1", exact: true }).click()
  await page.getByRole("button", { name: "Reset session" }).click()
  await page.getByRole("button", { name: "Confirm reset" }).click()
  await expect(page.locator("#attempt-text")).toHaveText(
    "Reset after 1 split. New golds: 5-1.",
  )
  await page.getByRole("button", { name: "Discard", exact: true }).click()
  await page.getByRole("button", { name: "Confirm discard" }).click()
  await expect(page.locator("#attempt")).toBeHidden()
  expect(stream.state().run.pending).toBeNull()
})

test("loading a plan mid-run warns, then asks to save the attempt", async ({
  stream,
}) => {
  const page = stream.dashboard
  await loadPlan(page)
  await page.getByRole("button", { name: "Start splits" }).click()
  await expect(page.locator("#run-info")).toHaveText(/Attempt running/)
  await page.locator("#plan-file").setInputFiles({
    name: "other.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ goal: "Other", segments: ["a"] })),
  })
  await expect(page.locator("#plan-summary")).toHaveText(/ends the running attempt/)
  await page.getByRole("button", { name: "Confirm load plan" }).click()
  await expect(page.locator("#attempt-text")).toHaveText(/^Reset after 0 splits\./)
  await expect(page.locator("#run-info")).toHaveText("splits/other.splits.json")
})

test("splits show deltas against the PB, golds, and live time behind", async ({
  stream,
}) => {
  writeSplits(stream.splitsDir, [
    ["5-1", 1, 1],
    ["5-2", 3_600_000, 3_600_000],
  ])
  const hud = await stream.overlay("hud.html?layout=strip")
  const page = stream.dashboard
  await loadPlan(page)
  await expect(page.locator("#run-info")).toHaveText(/Sum of best 1:00:00/)
  await expect(hud.locator("#sob")).toHaveText("Sum of best 1:00:00")
  await page.getByRole("button", { name: "Start splits" }).click()
  // Already behind a 1 ms PB split, so the running split shows its delta.
  await expect(hud.locator("#splits li.current .delta.behind")).toHaveText(/^\+\d\.\d$/)

  await page.getByRole("button", { name: "5-1", exact: true }).click()
  const first = hud.locator("#splits li").nth(0).locator(".delta")
  await expect(first).toHaveClass("delta behind")
  // Ahead of an hour-long PB: no live delta while running.
  await expect(hud.locator("#splits li.current .delta")).toHaveText("")

  await page.getByRole("button", { name: "5-2", exact: true }).click()
  const second = hud.locator("#splits li").nth(1).locator(".delta")
  await expect(second).toHaveClass("delta ahead gold")
  await expect(second).toHaveText(/^-59:5\d$/)
  await expect(page.locator("#segments .delta").nth(1)).toHaveClass("delta ahead gold")
  await expect(page.locator("#attempt-text")).toHaveText(/New golds: 5-2\. New PB\.$/)
})

test("a splits file for another route warns and compares nothing", async ({
  stream,
}) => {
  writeSplits(stream.splitsDir, [["Old route", 1, 1]])
  const page = stream.dashboard
  await loadPlan(page)
  await expect(page.locator("#run-info")).toHaveText(/don't match splits\/nsmb/)
  await expect(page.locator("#run-info")).toHaveClass(/error/)
  await page.getByRole("button", { name: "Start splits" }).click()
  await page.getByRole("button", { name: "5-1", exact: true }).click()
  await expect(page.locator("#segments .delta").first()).toHaveText("")
})

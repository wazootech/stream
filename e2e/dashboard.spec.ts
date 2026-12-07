import { readFileSync } from "node:fs"
import { expect, send, test } from "./fixtures.ts"

test("setting the goal and title saves them and shows them", async ({ stream }) => {
  const page = stream.dashboard
  await send(page, "goal", "Review open PRs")
  await send(page, "title", "Late Night")
  await expect(page.locator("#now-goal")).toHaveText("Review open PRs")
  await expect(page.locator("#now-title")).toHaveText("Late Night")
  await expect(page.locator('form[data-command="goal"] input')).toHaveValue("")
  expect(stream.state()).toMatchObject({
    goal: "Review open PRs",
    title: "Late Night",
  })
})

test("segments are added, split, paused, reopened, and removed", async ({ stream }) => {
  const page = stream.dashboard
  await send(page, "task add", "first")
  await send(page, "task add", "second")
  await expect(page.getByRole("button", { name: "Pause" })).toBeDisabled()
  await page.getByRole("button", { name: "Start splits" }).click()
  await expect.poll(() => stream.state().splitFrom).not.toBeNull()
  await expect(page.getByRole("button", { name: "Timing…" })).toBeDisabled()

  const first = page.getByRole("button", { name: "first", exact: true })
  await first.click()
  await expect(page.locator("#segments li.done")).toHaveText(/first/)
  expect(stream.state().segments[0].ms).toBeGreaterThan(0)

  await page.getByRole("button", { name: "Pause" }).click()
  await expect.poll(() => stream.state().splitFrom).toBeNull()
  await expect(page.getByRole("button", { name: "Resume splits" })).toBeEnabled()

  await first.click()
  await expect(page.locator("#segments li.done")).toHaveCount(0)
  await page.getByRole("button", { name: "Remove task 1" }).click()
  await expect(page.locator("#segments li")).toHaveText([/second/])
  expect(stream.state().segments.map((segment) => segment.name)).toEqual(["second"])
})

test("clearing segments needs a confirmation", async ({ stream }) => {
  const page = stream.dashboard
  await send(page, "task add", "keep me")
  const clear = page.getByRole("button", { name: "Clear tasks", exact: true })
  const confirm = page.getByRole("button", { name: "Confirm clear tasks" })
  await expect(confirm).toBeHidden()

  await clear.click()
  await page.getByRole("button", { name: "Cancel" }).click()
  await expect(confirm).toBeHidden()
  expect(stream.state().segments).toHaveLength(1)

  await clear.click()
  await confirm.click()
  await expect(page.locator("#segments li")).toHaveText("No tasks yet.")
  expect(stream.state().segments).toEqual([])
})

test("a double click on reset backs out instead of resetting", async ({ stream }) => {
  const page = stream.dashboard
  await send(page, "goal", "do not lose this")
  await page.getByRole("button", { name: "Reset session" }).dblclick()
  await expect(page.getByRole("button", { name: "Reset session" })).toBeVisible()
  expect(stream.state().goal).toBe("do not lose this")

  await page.getByRole("button", { name: "Reset session" }).click()
  await page.getByRole("button", { name: "Confirm reset" }).click()
  await expect(page.locator("#now-goal")).toHaveText("(no goal yet)")
  expect(stream.state().goal).toBe("")
})

test("the timer and break start and stop", async ({ stream }) => {
  const page = stream.dashboard
  const stop = page.getByRole("button", { name: "Stop" })
  await expect(stop).toBeDisabled()

  await page.getByLabel("Timer minutes").fill("10")
  await page.getByLabel("Timer label").fill("Deep work")
  await page.locator('form[data-command="timer"] button').click()
  await expect(page.locator("#now-timer")).toHaveText("Deep work")
  await expect(page.locator("#clock")).toHaveText(/^(10:00|09:5\d)$/)

  await page.getByRole("button", { name: "Break", exact: true }).click()
  await expect(page.locator("#now-timer")).toHaveText("Break")
  await stop.click()
  await expect(page.locator("#clock")).toHaveText("--:--")
  expect(stream.state().timer).toBeNull()
})

test("the chat, alert, and music buttons work", async ({ stream }) => {
  const page = stream.dashboard
  const card = (title: string) =>
    page.locator("section", { has: page.getByRole("heading", { name: title }) })

  await card("Chat on screen").getByRole("button", { name: "Test" }).click()
  await expect.poll(() => stream.state().chat.length).toBeGreaterThan(0)
  await card("Chat on screen").getByRole("button", { name: "Clear" }).click()
  await expect.poll(() => stream.state().chat.length).toBe(0)

  await card("Alerts").getByRole("button", { name: "Test" }).click()
  await expect(page.locator("#alert-count")).toHaveText(/^7 recent alerts/)
  await card("Alerts").getByRole("button", { name: "Clear" }).click()
  await expect(page.locator("#alert-count")).toHaveText(/^0 recent alerts/)

  await card("Music label").getByRole("button", { name: "Off" }).click()
  await expect(page.locator("#now-music")).toHaveText("(hidden)")
  await card("Music label")
    .getByRole("button", { name: /StreamBeats/ })
    .click()
  await expect(page.locator("#now-music")).toHaveText("StreamBeats - Electric")
})

test("a stopped server is reported on the page", async ({ stream }) => {
  stream.stopServer()
  await expect(stream.dashboard.locator("#message")).toHaveText(/not responding/)
})

test("the page fits a narrow dock without sideways scrolling", async ({ stream }) => {
  const page = stream.dashboard
  await send(page, "task add", "a".repeat(120))
  await page.setViewportSize({ width: 300, height: 800 })
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
})

test("typing ahead of a slow save is not wiped", async ({ stream }) => {
  const page = stream.dashboard
  let release = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  await page.route("**/api/command", async (route) => {
    await gate
    await route.continue()
  })
  const input = page.getByRole("textbox", { name: "Task" })
  await send(page, "task add", "first")
  await input.fill("second")
  release()
  await expect(page.locator("#segments li")).toHaveText([/first/])
  await expect(input).toHaveValue("second")
})

test("a plan file loads only after confirming", async ({ stream }) => {
  const page = stream.dashboard
  await send(page, "task add", "old segment")
  const file = {
    name: "plan.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({ goal: "Planned goal", segments: ["one", "two"] }),
    ),
  }
  const input = page.locator("#plan-file")

  await input.setInputFiles(file)
  await expect(page.locator("#plan-summary")).toHaveText("Planned goal: 2 tasks")
  await page.locator("#plan-cancel").click()
  expect(stream.state().segments.map((segment) => segment.name)).toEqual([
    "old segment",
  ])

  await input.setInputFiles(file)
  await page.getByRole("button", { name: "Confirm load plan" }).click()
  await expect(page.locator("#now-goal")).toHaveText("Planned goal")
  await expect(page.locator("#segments li")).toHaveText([/one/, /two/])
  await expect(page.locator("#plan-actions")).toBeHidden()
})

test("sections follow the layout file, and unknown names are reported", async ({
  stream,
}) => {
  const page = stream.dashboard
  const shown = () =>
    page
      .locator("main > section:visible")
      .evaluateAll((all) => all.map((s) => s.getAttribute("data-section")))
  const layout = JSON.parse(readFileSync("dashboard/layout.json", "utf8"))
  await expect.poll(shown).toEqual(layout.sections)

  const unknown = await page.evaluate(async () => {
    // The page's own module, loaded by URL in the browser.
    const url = "/layout.js"
    const { arrange } = (await import(url)) as typeof import("../dashboard/layout.js")
    return arrange(["segments", "nope", "goal"])
  })
  expect(unknown).toEqual(["nope"])
  expect(await shown()).toEqual(["segments", "goal"])
})

test("a segments file replaces the segments only after confirming", async ({
  stream,
}) => {
  const page = stream.dashboard
  await send(page, "goal", "Keep this goal")
  await send(page, "task add", "old segment")
  const file = {
    name: "segments.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(["5-1", "5-2", "5-3"])),
  }
  const input = page.locator("#segments-file")

  await input.setInputFiles(file)
  await expect(page.locator("#segments-summary")).toHaveText("3 tasks")
  await page.locator("#segments-cancel").click()
  expect(stream.state().segments.map((segment) => segment.name)).toEqual([
    "old segment",
  ])

  await input.setInputFiles(file)
  await page.getByRole("button", { name: "Confirm replace tasks" }).click()
  await expect(page.locator("#segments li")).toHaveText([/5-1/, /5-2/, /5-3/])
  await expect(page.locator("#now-goal")).toHaveText("Keep this goal")
  await expect(page.locator("#segments-actions")).toBeHidden()
})

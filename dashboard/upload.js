// @ts-check
// File pickers that replace part of the session. The page shows what the file
// holds and asks before sending it.
import { attemptRunning } from "./view.js"

const RESET_NOTE =
  " Loading ends the running attempt as a reset; you can save it after."

/** @param {string} text */
function parse(text) {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** @param {unknown} value */
const count = (value) => (Array.isArray(value) ? value.length : 0)

/**
 * @param {unknown} body
 * @param {string} key
 */
const field = (body, key) =>
  body && typeof body === "object"
    ? /** @type {Record<string, unknown>} */ (body)[key]
    : undefined

/** @type {Record<string, (body: unknown) => string>} */
const SUMMARIES = {
  plan: (body) =>
    `${String(field(body, "goal") ?? "(no goal)")}: ${count(field(body, "segments"))} tasks`,
  segments: (body) =>
    `${count(Array.isArray(body) ? body : field(body, "segments"))} tasks`,
}

/**
 * Wires the picker whose element ids start with `prefix`: -file, -summary,
 * -actions, -cancel, and -load.
 * @param {"plan" | "segments"} prefix
 * @param {(text: string, name: string) => Promise<boolean>} load Sends the text
 *   and file name; true on success.
 */
export function wireUpload(prefix, load) {
  const $ = (/** @type {string} */ id) => window.Session.$(`${prefix}-${id}`)
  const input = /** @type {HTMLInputElement} */ ($("file"))
  let text = ""
  let name = ""

  const reset = () => {
    text = ""
    name = ""
    input.value = ""
    $("summary").textContent = ""
    $("actions").hidden = true
  }

  input.addEventListener("change", async () => {
    const file = input.files?.[0]
    if (!file) return reset()
    text = await file.text()
    name = file.name
    const body = parse(text)
    $("summary").textContent =
      body === undefined
        ? "This file is not valid JSON."
        : SUMMARIES[prefix](body) + (attemptRunning() ? RESET_NOTE : "")
    $("actions").hidden = false
  })
  $("cancel").addEventListener("click", reset)
  $("load").addEventListener("click", async () => {
    if (await load(text, name)) reset()
  })
}

// @ts-check
// File pickers that replace part of the session. The page shows what the file
// holds and asks before sending it.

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
    `${String(field(body, "goal") ?? "(no goal)")}: ${count(field(body, "tasks"))} tasks`,
  tasks: (body) => `${count(Array.isArray(body) ? body : field(body, "tasks"))} tasks`,
}

/**
 * Wires the picker whose element ids start with `prefix`: -file, -summary,
 * -actions, -cancel, and -load.
 * @param {"plan" | "tasks"} prefix
 * @param {(text: string) => Promise<boolean>} load Sends the text; true on success.
 */
export function wireUpload(prefix, load) {
  const $ = (/** @type {string} */ id) => window.Session.$(`${prefix}-${id}`)
  const input = /** @type {HTMLInputElement} */ ($("file"))
  let text = ""

  const reset = () => {
    text = ""
    input.value = ""
    $("summary").textContent = ""
    $("actions").hidden = true
  }

  input.addEventListener("change", async () => {
    const file = input.files?.[0]
    if (!file) return reset()
    text = await file.text()
    const body = parse(text)
    $("summary").textContent =
      body === undefined ? "This file is not valid JSON." : SUMMARIES[prefix](body)
    $("actions").hidden = false
  })
  $("cancel").addEventListener("click", reset)
  $("load").addEventListener("click", async () => {
    if (await load(text)) reset()
  })
}

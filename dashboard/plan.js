// @ts-check
// Loads a session plan file. It replaces the goal and tasks, so the page shows what
// the file holds and asks before sending it.

/** @param {string} text */
function summarize(text) {
  try {
    const plan = JSON.parse(text)
    const count = Array.isArray(plan?.tasks) ? plan.tasks.length : 0
    return `${plan?.goal ?? "(no goal)"}: ${count} tasks`
  } catch {
    return "This file is not valid JSON."
  }
}

/** @param {(text: string) => Promise<boolean>} load Sends the text; true on success. */
export function wirePlan(load) {
  const $ = window.Session.$
  const input = /** @type {HTMLInputElement} */ ($("plan-file"))
  const summary = $("plan-summary")
  const actions = $("plan-actions")
  let text = ""

  const reset = () => {
    text = ""
    input.value = ""
    summary.textContent = ""
    actions.hidden = true
  }

  input.addEventListener("change", async () => {
    const file = input.files?.[0]
    if (!file) return reset()
    text = await file.text()
    summary.textContent = summarize(text)
    actions.hidden = false
  })
  $("plan-cancel").addEventListener("click", reset)
  $("plan-load").addEventListener("click", async () => {
    if (await load(text)) reset()
  })
}

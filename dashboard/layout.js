// @ts-check
// Shows the sections named in the layout file, in its order, and hides the rest.

/**
 * Moves the listed sections into order and hides the others.
 * @param {string[]} ids Section ids, top to bottom.
 * @returns {string[]} Ids that match no section, so the page can report them.
 */
export function arrange(ids) {
  const main = /** @type {HTMLElement} */ (document.querySelector("main"))
  /** @type {Map<string, HTMLElement>} */
  const sections = new Map()
  for (const section of main.querySelectorAll("section[data-section]")) {
    sections.set(
      section.getAttribute("data-section") ?? "",
      /** @type {HTMLElement} */ (section),
    )
  }
  for (const section of sections.values())
    section.hidden = !ids.includes(section.dataset.section ?? "")
  for (const id of ids) {
    const section = sections.get(id)
    if (section) main.append(section)
  }
  return ids.filter((id) => !sections.has(id))
}

/**
 * Fetches the layout and applies it. Any problem leaves every section showing.
 * @returns {Promise<string | null>} A problem to report, or null.
 */
export async function applyLayout() {
  let body
  try {
    const response = await fetch("/layout.json", { signal: AbortSignal.timeout(5000) })
    body = await response.json()
  } catch {
    return "Couldn't read the layout file, so every section shows."
  }
  const ids = body?.sections
  if (!Array.isArray(ids) || !ids.every((id) => typeof id === "string")) {
    return `The layout file needs "sections": a list of section names.`
  }
  const unknown = arrange(ids)
  return unknown.length ? `Unknown layout section: ${unknown.join(", ")}` : null
}

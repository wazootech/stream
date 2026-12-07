// @ts-check
// The checklist. Segment text goes in through textContent only.

/** @typedef {import("../src/state.ts").Segment} Segment */
/** @typedef {import("../src/state.ts").State} State */
/** @typedef {(argv: string[], expect?: string) => void} Run */

/**
 * @param {string} text
 * @param {string} className
 * @param {() => void} onClick
 */
function button(text, className, onClick) {
  const node = document.createElement("button")
  node.type = "button"
  node.className = className
  node.textContent = text
  node.addEventListener("click", onClick)
  return node
}

/**
 * @param {Segment} segment
 * @param {number} n The segment number the CLI uses, starting at 1.
 * @param {Run} run
 */
function row(segment, n, run) {
  const li = document.createElement("li")
  li.className = segment.skipped ? "done skipped" : segment.done ? "done" : ""
  const verb = segment.done ? "undo" : "done"
  const toggle = button(segment.name, "toggle", () =>
    run(["task", verb, String(n)], segment.name),
  )
  toggle.title = segment.skipped
    ? "Skipped. Reopen"
    : segment.done
      ? "Reopen"
      : "Mark done"
  const delta = document.createElement("span")
  delta.className = "delta"
  delta.dataset.index = String(n - 1)
  const remove = button("x", "remove", () =>
    run(["task", "rm", String(n)], segment.name),
  )
  remove.setAttribute("aria-label", `Remove task ${n}`)
  li.append(toggle, delta, remove)
  return li
}

/**
 * Updates each row's delta against the PB and its gold marker.
 * @param {HTMLElement} list
 * @param {State} state
 */
export function renderDeltas(list, state) {
  for (const node of list.querySelectorAll(".delta")) {
    const split = window.Compare.info(state, Number(node.getAttribute("data-index")))
    node.textContent = split.delta
    node.className = `delta ${split.kind}${split.gold ? " gold" : ""}`
  }
}

/**
 * @param {HTMLElement} list
 * @param {Segment[]} segments
 * @param {Run} run
 */
export function renderSegments(list, segments, run) {
  if (segments.length === 0) {
    const li = document.createElement("li")
    li.className = "empty"
    li.textContent = "No tasks yet."
    list.replaceChildren(li)
    return
  }
  list.replaceChildren(...segments.map((segment, i) => row(segment, i + 1, run)))
}

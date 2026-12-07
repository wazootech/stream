// @ts-check
// Goal, segment splits (time spent per segment, LiveSplit style), and a small timer.
;(() => {
  const { $, watchState, remainingMs, formatClock } = window.Session
  const { info, sumOfBest } = window.Compare
  const layout = new URLSearchParams(location.search).get("layout")
  document.body.dataset.layout = layout === "compact" ? "compact" : "strip"
  /** Rows that fit in the strip. */
  const ROWS = 4

  /** @type {import("../src/state.ts").State | null} */
  let state = null

  const current = () => state?.segments.findIndex((segment) => !segment.done) ?? -1

  /** @param {number} index */
  const spent = (index) => (state ? window.Compare.spent(state, index) : 0)

  const format = window.Compare.formatTime

  /** @param {string} tag @param {string} className @param {string} [text] */
  function el(tag, className, text = "") {
    const node = document.createElement(tag)
    node.className = className
    node.textContent = text
    return node
  }

  /** Redraws the rows around the current segment. */
  function renderStatic() {
    $("goal").textContent = state?.goal || "Getting set up"
    const segments = state?.segments ?? []
    const now = current()
    const middle = now < 0 ? segments.length : now
    const first = Math.max(0, Math.min(middle - 2, segments.length - ROWS))
    const rows = segments.slice(first, first + ROWS).map((segment, i) => {
      const index = first + i
      const kind = segment.done ? "done" : index === now ? "current" : "next"
      const li = el("li", kind)
      if (segment.skipped) li.classList.add("skipped")
      const time = el("span", "time")
      time.dataset.index = String(index)
      const delta = el("span", "delta")
      delta.dataset.index = String(index)
      li.append(el("span", "name", segment.name), delta, time)
      return li
    })
    if (rows.length === 0) rows.push(el("li", "empty", "No tasks yet."))
    $("splits").replaceChildren(...rows)
    $("total-row").hidden = segments.length === 0
  }

  function renderClocks() {
    for (const node of document.querySelectorAll("#splits .time")) {
      const ms = spent(Number(node.getAttribute("data-index")))
      node.textContent = ms > 0 ? format(ms) : "-"
    }
    for (const node of document.querySelectorAll("#splits .delta")) {
      const split = state ? info(state, Number(node.getAttribute("data-index"))) : null
      node.textContent = split?.delta ?? ""
      node.className = `delta ${split?.kind ?? ""}${split?.gold ? " gold" : ""}`
    }
    const total = (state?.segments ?? []).reduce((sum, _, i) => sum + spent(i), 0)
    $("total").textContent = format(total)
    const best = state ? sumOfBest(state) : null
    $("sob").textContent = best === null ? "" : `Sum of best ${format(best)}`
    const timer = state?.timer ?? null
    const left = remainingMs(timer)
    $("timer").classList.toggle("done", !!timer && left === 0)
    $("timer").hidden = !timer
    $("timer-label").textContent = timer
      ? left === 0
        ? `${timer.label}: time!`
        : timer.label
      : ""
    $("clock").textContent = timer ? formatClock(left) : ""
    $("bar").style.width = timer ? `${(1 - left / timer.durationMs) * 100}%` : "0%"
  }

  watchState((next) => {
    state = next
    renderStatic()
    renderClocks()
  })
  setInterval(renderClocks, 250)
  renderStatic()
  renderClocks()
})()

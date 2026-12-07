// @ts-check
// A run compared with its splits file: deltas against the PB, golds, and the sum of
// best. Shared by the HUD and the dashboard, so it is a classic script too.
;(() => {
  /** @typedef {import("../src/state.ts").State} State */
  /** @typedef {Window["Compare"]["NONE"]} SplitInfo */

  /** @type {SplitInfo} */
  const NONE = { delta: "", kind: "", gold: false }

  /** @param {State} state */
  const currentIndex = (state) => state.segments.findIndex((segment) => !segment.done)

  /** @type {Window["Compare"]["spent"]} */
  function spent(state, index, now = Date.now()) {
    const from = state.splitFrom
    const running = typeof from === "number" && index === currentIndex(state)
    return (state.segments[index]?.ms ?? 0) + (running ? Math.max(0, now - from) : 0)
  }

  /** @type {Window["Compare"]["comparison"]} */
  function comparison(state) {
    const times = state.run?.comparison ?? null
    const same =
      times?.length === state.segments.length &&
      times.every((time, i) => time.name === state.segments[i].name)
    return same ? times : null
  }

  /** @type {Window["Compare"]["mismatch"]} */
  const mismatch = (state) => !!state.run?.comparison && !comparison(state)

  /** @type {Window["Compare"]["formatTime"]} */
  function formatTime(ms) {
    const total = Math.floor(ms / 1000)
    const two = (/** @type {number} */ n) => String(n).padStart(2, "0")
    const h = Math.floor(total / 3600)
    const m = Math.floor(total / 60) % 60
    return h > 0 ? `${h}:${two(m)}:${two(total % 60)}` : `${m}:${two(total % 60)}`
  }

  /** @type {Window["Compare"]["formatDelta"]} */
  function formatDelta(ms) {
    const sign = ms < 0 ? "-" : "+"
    const abs = Math.abs(ms)
    if (abs >= 60_000) return sign + formatTime(abs)
    const tenths = Math.floor(abs / 100)
    return `${sign}${Math.floor(tenths / 10)}.${tenths % 10}`
  }

  /**
   * Cumulative time at each segment, and at the last split before each one.
   * @param {State} state
   * @param {number} now
   */
  function cumulative(state, now) {
    let sum = 0
    let lastSplit = 0
    return state.segments.map((segment, i) => {
      const before = lastSplit
      sum += spent(state, i, now)
      if (segment.done && !segment.skipped) lastSplit = sum
      return { at: sum, before }
    })
  }

  /**
   * What to show next to a segment. A finished split shows its delta against the PB and
   * whether it is a gold; the running split shows one only once behind PB pace.
   * @type {Window["Compare"]["info"]}
   */
  function info(state, index, now = Date.now()) {
    const times = comparison(state)
    const segment = state.segments[index]
    if (!times || !segment || segment.skipped) return NONE
    const { at, before } = cumulative(state, now)[index]
    const { pb, best } = times[index]
    if (at === 0) return NONE
    const delta = pb === null ? null : at - pb
    if (segment.done) {
      return {
        delta: delta === null ? "" : formatDelta(delta),
        kind: delta === null ? "" : delta > 0 ? "behind" : "ahead",
        gold: best === null || at - before <= best,
      }
    }
    const live = state.run?.started != null && index === currentIndex(state)
    if (!live || delta === null || delta <= 0) return NONE
    return { delta: formatDelta(delta), kind: "behind", gold: false }
  }

  /** @type {Window["Compare"]["sumOfBest"]} */
  function sumOfBest(state) {
    const times = comparison(state)
    if (!times?.length || times.some((s) => s.best === null)) return null
    return times.reduce((sum, s) => sum + (s.best ?? 0), 0)
  }

  window.Compare = {
    NONE,
    spent,
    comparison,
    mismatch,
    formatTime,
    formatDelta,
    info,
    sumOfBest,
  }
})()

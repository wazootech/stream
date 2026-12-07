// @ts-check
// Draws the latest snapshot. Inputs are never touched, so a refresh can't
// overwrite what is being typed.
import { renderDeltas, renderSegments } from "./segments.js"

/** @typedef {import("../src/state.ts").State} State */
/** @typedef {import("../src/dashboard/api.ts").Snapshot} Snapshot */
/** @typedef {import("./segments.js").Run} Run */

/** @type {State | null} */
let state = null
let drawnSegments = ""

/** @param {string} id @param {string} text */
function set(id, text) {
  window.Session.$(id).textContent = text
}

/** @param {string} selector @param {boolean} disabled */
function disable(selector, disabled) {
  for (const node of document.querySelectorAll(selector)) {
    if (node instanceof HTMLButtonElement) node.disabled = disabled
  }
}

/** Whether an attempt is being run, so loading a file would end it. */
export const attemptRunning = () => state?.run.started != null

/** @param {State} current */
function runInfo(current) {
  const { formatTime, mismatch, sumOfBest } = window.Compare
  const { run } = current
  if (run.id === null) return ""
  const file = `splits/${run.id}.splits.json`
  if (mismatch(current)) {
    return `The tasks don't match ${file}, so there is no comparison. To change the route, rename or delete that file.`
  }
  const best = sumOfBest(current)
  const notes = [file, best === null ? "" : `Sum of best ${formatTime(best)}`]
  if (run.started !== null) notes.push("Attempt running")
  return notes.filter(Boolean).join(" · ")
}

/**
 * Names the start button after what it would do, like LiveSplit's Start and
 * Resume, and turns off whichever button has nothing to do.
 * @param {State} current
 */
function renderSplitButtons(current) {
  const { segments, splitFrom, run } = current
  const timing = splitFrom !== null
  const open = segments.some((segment) => !segment.done)
  const begun =
    run.started !== null || segments.some((segment) => segment.done || segment.ms > 0)
  const start = window.Session.$("split-start")
  start.textContent = timing
    ? "Timing…"
    : begun && open
      ? "Resume splits"
      : "Start splits"
  disable("#split-start", timing || !open || run.pending !== null)
  disable("#split-pause", !timing)
}

/** @param {Snapshot} snapshot */
function renderRun(snapshot) {
  const info = window.Session.$("run-info")
  info.textContent = runInfo(snapshot.state)
  info.hidden = !info.textContent
  info.classList.toggle("error", window.Compare.mismatch(snapshot.state))
  window.Session.$("attempt").hidden = snapshot.attempt === null
  set("attempt-text", snapshot.attempt ?? "")
}

function renderClock() {
  const { $, remainingMs, formatClock } = window.Session
  const timer = state?.timer ?? null
  const left = remainingMs(timer)
  $("timer").classList.toggle("done", !!timer && left === 0)
  set("now-timer", timer ? timer.label : "No timer running")
  set("clock", timer ? formatClock(left) : "--:--")
  $("bar").style.width = timer ? `${(1 - left / timer.durationMs) * 100}%` : "0%"
  if (state) renderDeltas($("segments"), state)
}

/**
 * @param {Snapshot} snapshot
 * @param {Run} run
 */
export function show(snapshot, run) {
  state = snapshot.state
  const { title, goal, segments, music, alerts } = state
  set("now-title", title)
  set("now-goal", goal || "(no goal yet)")
  set("now-music", music || "(hidden)")
  set("alert-count", `${alerts.length} recent alerts in the session.`)
  set("status", snapshot.status)
  disable("#timer-stop", !state.timer)

  // Redraw only on change, so a refresh doesn't steal focus from a segment button.
  const key = JSON.stringify([segments, state.run.comparison])
  if (key !== drawnSegments) {
    drawnSegments = key
    renderSegments(window.Session.$("segments"), segments, run)
  }
  renderRun(snapshot)
  renderSplitButtons(state)
  renderClock()
}

setInterval(renderClock, 250)

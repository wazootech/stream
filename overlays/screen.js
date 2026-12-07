// @ts-check
;(() => {
  const { $, watchState, remainingMs, formatClock } = window.Session
  const raw = new URLSearchParams(location.search).get("mode")
  const mode = raw === "break" ? raw : "starting"
  document.body.dataset.mode = mode

  // A rotating nudge for breaks, so moving is part of the show.
  const BREAK_NUDGES = [
    "Stand up. Stretch. The tasks will keep.",
    "Water. Actual water.",
    "Look at something far away for twenty seconds.",
    "Walk a lap around the room.",
    "Shoulders down. Unclench your jaw.",
  ]

  /** @type {import("../src/state.ts").State | null} */
  let state = null

  /** @param {import("../src/state.ts").Segment[]} segments */
  function renderSegments(segments) {
    const ul = $("segments")
    ul.replaceChildren()
    for (const segment of segments) {
      const li = document.createElement("li")
      li.className = segment.done ? "done" : ""
      const label = document.createElement("span")
      label.textContent = segment.name
      li.append(label)
      ul.append(li)
    }
  }

  function render() {
    $("title").textContent = state?.title || "Wazoo Live"
    const segments = state?.segments ?? []
    const hasTimer = !!state?.timer
    // Music plays on the waiting and break scenes, so only they show it.
    const track = state?.music
    $("music").textContent = track ? `Now playing: ${track}` : ""
    $("music").hidden = !track

    if (mode === "starting") {
      $("headline").textContent = "Starting soon"
      $("subline").textContent = state?.goal || ""
      $("list-title").textContent = "Today's tasks"
      renderSegments(segments)
      $("list").hidden = segments.length === 0
      $("clock").hidden = !hasTimer
    } else {
      $("headline").textContent = "Break"
      const nudge = Math.floor(Date.now() / 15000) % BREAK_NUDGES.length
      $("subline").textContent = BREAK_NUDGES[nudge]
      $("list").hidden = true
      $("clock").hidden = !hasTimer
    }
  }

  function renderClock() {
    if (state?.timer) {
      $("clock").textContent = formatClock(remainingMs(state.timer))
    }
  }

  watchState((next) => {
    state = next
    render()
    renderClock()
  })
  setInterval(renderClock, 250)
  setInterval(render, 5000) // keeps the break nudge rotating
  render()
})()

import { source } from "./obs.ts"
import type { Json } from "./obs.ts"

/**
 * The Windows taskbar is 48 px tall at 100% display scaling. Multiply by your
 * scaling for a screen set higher: 72 at 150%, 96 at 200%.
 */
export const TASKBAR_PX = 48

/** Pixels cut from the bottom of each screen capture, to hide the taskbar. */
export interface ScreenCrops {
  display: number
  game: number
}

/** Cuts the taskbar off a screen capture. Change it later in the source's Filters. */
function taskbarCrop(bottom: number): Json {
  return source("crop_filter", "Hide Taskbar", { relative: true, bottom })
}

/**
 * A whole-monitor capture. Which monitor it shows is picked in OBS, because
 * monitor IDs are machine-specific.
 */
function screen(name: string, monitor: number, cropBottom: number): Json {
  const filters = cropBottom > 0 ? [taskbarCrop(cropBottom)] : []
  return source(
    "monitor_capture",
    name,
    { monitor, method: 0, capture_cursor: true },
    { filters },
  )
}

/**
 * **Display** is the main screen. **Game Screen** is the second monitor, where
 * games run; everything on it shows on stream.
 */
export function screenSources(crops: ScreenCrops): { display: Json; game: Json } {
  return {
    display: screen("Display", 0, crops.display),
    game: screen("Game Screen", 1, crops.game),
  }
}

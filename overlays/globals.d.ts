import type { SegmentTimes } from "../src/run/types.ts"
import type { State, Timer } from "../src/state.ts"

interface SessionApi {
  /** Reloads state.js every couple of seconds and reports the latest. */
  watchState(onState: (state: State | null) => void): void
  remainingMs(timer: Timer | null, now?: number): number
  formatClock(ms: number): string
  /** Typed shorthand for `document.getElementById`. */
  $(id: string): HTMLElement
}

/** What to show next to one segment. */
interface SplitInfo {
  /** Against the PB split, such as "-1.2" or "+0:05"; empty for none. */
  delta: string
  kind: "" | "ahead" | "behind"
  /** The segment is at least as fast as the best segment. */
  gold: boolean
}

interface CompareApi {
  NONE: SplitInfo
  /** Time on a segment, including the running split. */
  spent(state: State, index: number, now?: number): number
  /** The splits file's times when its segment names match the route's, else null. */
  comparison(state: State): SegmentTimes[] | null
  /** There is a splits file, but its segment names don't match the route's. */
  mismatch(state: State): boolean
  /** `m:ss`, or `h:mm:ss` from an hour up. */
  formatTime(ms: number): string
  /** Signed: tenths under a minute ("-1.2"), else "+1:05". */
  formatDelta(ms: number): string
  info(state: State, index: number, now?: number): SplitInfo
  /** The sum of golds, or null while any segment has none. */
  sumOfBest(state: State): number | null
}

declare global {
  interface Window {
    STREAM_STATE?: State
    Session: SessionApi
    Compare: CompareApi
  }
}

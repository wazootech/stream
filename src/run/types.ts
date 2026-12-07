// LiveSplit-style runs, simplified from livesplit-core's `Run` (see wazootech/stream#53).
// Every time is wall-clock milliseconds with paused time left out.

/** One started attempt, as `splits/<id>.splits.json` records it. */
export interface SplitsAttempt {
  /** Counts up from 1. */
  id: number
  /** ISO 8601 time of the first `task start`. */
  started: string
  /** ISO 8601 time of the finish or reset. */
  ended: string
  /** The final time, or null when the attempt was reset before the last split. */
  ms: number | null
  /** Time spent paused during the attempt. */
  pauseMs: number
}

/** One split of the route, matched to a segment by position. */
export interface SplitsSegment {
  name: string
  /** Cumulative split time in the PB run, or null when it has none. */
  pb: number | null
  /** The best segment (gold): the fastest this segment has been on its own. */
  best: number | null
  /** Attempt id to this segment's time in that attempt; null marks a skip. */
  history: Record<string, number | null>
}

/** The machine-written file, in the shape of LiveSplit's `Run`. */
export interface SplitsFile {
  $schema?: string
  version: 1
  attempts: SplitsAttempt[]
  segments: SplitsSegment[]
}

/** What the HUD and dashboard compare against: a segment without its history. */
export type SegmentTimes = Omit<SplitsSegment, "history">

/** What saving an attempt would change, worked out when it ends. */
export interface Outcome {
  /** Indexes of segments whose time beats their gold. */
  golds: number[]
  /** Whether the attempt finished faster than the PB, or there was none. */
  pb: boolean
  /** The segments no longer match the splits file's segment names. */
  mismatch: boolean
}

/** A finished or reset attempt, kept until it is saved or discarded. */
export interface PendingAttempt extends Outcome {
  /** The splits file it belongs to. */
  id: string
  /** Epoch milliseconds. */
  started: number
  ended: number
  ms: number | null
  pauseMs: number
  /** The segment names the attempt ran, in order. */
  names: string[]
  /** Cumulative split time per segment reached; null marks a skipped segment. */
  splits: (number | null)[]
}

export interface RunState {
  /** The splits file name for the loaded plan or segment list; null for typed segments. */
  id: string | null
  /** When the running attempt began, at the first `task start`; null between them. */
  started: number | null
  /** The splits file's PB and golds, or null when it has none yet. */
  comparison: SegmentTimes[] | null
  pending: PendingAttempt | null
}

export function defaultRun(): RunState {
  return { id: null, started: null, comparison: null, pending: null }
}

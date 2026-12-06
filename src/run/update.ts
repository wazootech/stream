import { segmentTimes } from "./times.ts"
import type { PendingAttempt, SplitsFile, SplitsSegment } from "./types.ts"

export const SCHEMA_REF = "./splits.schema.json"

/** A splits file for a route that has no times yet. */
export function emptySplits(names: string[]): SplitsFile {
  return {
    $schema: SCHEMA_REF,
    version: 1,
    attempts: [],
    segments: names.map((name) => ({ name, pb: null, best: null, history: {} })),
  }
}

/**
 * Applies one attempt in livesplit-core's reset order: append the attempt, update
 * golds (even for a reset run), replace the PB only when a finished run beat it,
 * then add this attempt's segment times to each history up to the last split.
 * The caller checks the route matches first.
 */
export function applyAttempt(file: SplitsFile, attempt: PendingAttempt): SplitsFile {
  const id = file.attempts.reduce((max, a) => Math.max(max, a.id), 0) + 1
  const attempts = [
    ...file.attempts,
    {
      id,
      started: new Date(attempt.started).toISOString(),
      ended: new Date(attempt.ended).toISOString(),
      ms: attempt.ms,
      pauseMs: attempt.pauseMs,
    },
  ]
  const times = segmentTimes(attempt.splits)
  const golds: SplitsSegment[] = file.segments.map((segment, i) => {
    const time = times[i] ?? null
    const beat = time !== null && (segment.best === null || time < segment.best)
    return beat ? { ...segment, best: time } : segment
  })
  const pbTime = file.segments.at(-1)?.pb ?? null
  const newPb = attempt.ms !== null && (pbTime === null || attempt.ms < pbTime)
  const segments = golds.map((segment, i) => {
    const pb = newPb ? (attempt.splits[i] ?? null) : segment.pb
    const reached = i < times.length
    const history = reached ? { ...segment.history, [id]: times[i] } : segment.history
    return { ...segment, pb, history }
  })
  return { $schema: SCHEMA_REF, version: 1, attempts, segments }
}

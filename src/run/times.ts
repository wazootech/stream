import type { Segment } from "../state.ts"
import type { Outcome, SegmentTimes } from "./types.ts"

/** A segment checked off in the run, as opposed to open or skipped. */
const split = (segment: Segment) => segment.done && !segment.skipped

/**
 * Cumulative split times for the segments reached, up to the last one checked off.
 * A segment's split is the time on every segment up to it, so a skip's time goes to the
 * next split. Open or skipped segments before the last split are null.
 */
export function attemptSplits(segments: Segment[]): (number | null)[] {
  const reached = segments.findLastIndex(split) + 1
  let sum = 0
  return segments.slice(0, reached).map((segment) => {
    sum += segment.ms
    return split(segment) ? sum : null
  })
}

/**
 * Each segment's own time: its split minus the last split before it that has a
 * time, as livesplit-core measures it. Skipped splits stay null.
 */
export function segmentTimes(splits: (number | null)[]): (number | null)[] {
  let previous = 0
  return splits.map((time) => {
    if (time === null) return null
    const segment = time - previous
    previous = time
    return segment
  })
}

/** Whether the segments are the same route as these segment names, by position. */
export function sameRoute(segments: { name: string }[], names: string[]): boolean {
  return (
    segments.length === names.length && segments.every((s, i) => s.name === names[i])
  )
}

/**
 * What saving would change: the segments that beat their gold, and whether a
 * finished attempt beat the PB. With no splits file yet, everything is new.
 */
export function outcome(
  comparison: SegmentTimes[] | null,
  names: string[],
  splits: (number | null)[],
  ms: number | null,
): Outcome {
  if (comparison && !sameRoute(comparison, names)) {
    return { golds: [], pb: false, mismatch: true }
  }
  const golds: number[] = []
  segmentTimes(splits).forEach((time, i) => {
    const best = comparison?.[i]?.best ?? null
    if (time !== null && (best === null || time < best)) golds.push(i)
  })
  const pbTime = comparison?.at(-1)?.pb ?? null
  return { golds, pb: ms !== null && (pbTime === null || ms < pbTime), mismatch: false }
}

/** The sum of golds, or null while any segment has none. */
export function sumOfBest(comparison: SegmentTimes[] | null): number | null {
  if (!comparison?.length) return null
  let sum = 0
  for (const { best } of comparison) {
    if (best === null) return null
    sum += best
  }
  return sum
}

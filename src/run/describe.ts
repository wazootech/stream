import { formatSplit } from "../splits.ts"
import type { State } from "../state.ts"
import { running } from "./attempt.ts"
import { sameRoute, sumOfBest } from "./times.ts"
import type { PendingAttempt } from "./types.ts"

/** Where a run's times are saved, relative to the repository. */
export const splitsPath = (id: string): string => `splits/${id}.splits.json`

/** One line on what saving the pending attempt would do, for the CLI and dashboard. */
export function pendingSummary(p: PendingAttempt): string {
  const reached = p.splits.filter((time) => time !== null).length
  const how =
    p.ms === null
      ? `Reset after ${reached} split${reached === 1 ? "" : "s"}`
      : `Finished in ${formatSplit(p.ms)}`
  if (p.mismatch) {
    return `${how}. The tasks don't match ${splitsPath(p.id)}, so it can't be saved: discard it, or rename or delete that file.`
  }
  const golds = p.golds.map((i) => p.names[i]).join(", ")
  const news = [golds && `New golds: ${golds}.`, p.pb && "New PB."].filter(Boolean)
  return [`${how}.`, ...news, news.length ? "" : "No new golds or PB."]
    .filter(Boolean)
    .join(" ")
}

/** The splits lines of `status`. */
export function describeRun(state: State): string[] {
  const { id, comparison, pending } = state.run
  const lines: string[] = []
  if (id !== null) {
    const names = state.segments.map((t) => t.name)
    const best = sumOfBest(comparison)
    const notes = [
      running(state) && "attempt running",
      best !== null && `sum of best ${formatSplit(best)}`,
      comparison && !sameRoute(comparison, names) && "tasks don't match, no comparison",
    ].filter(Boolean)
    lines.push(
      `Splits: ${splitsPath(id)}${notes.length ? ` (${notes.join(", ")})` : ""}`,
    )
  }
  if (pending) {
    lines.push(`Unsaved attempt: ${pendingSummary(pending)}`)
    lines.push("  Run `splits save` or `splits discard`.")
  }
  return lines
}

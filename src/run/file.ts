import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { UsageError } from "../state.ts"
import type { State } from "../state.ts"
import { splitsPath } from "./describe.ts"
import { ID_PATTERN } from "./id.ts"
import type { SplitsFile } from "./types.ts"

/** The gitignored folder that holds every splits file. */
export const defaultSplitsDir: string = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
  "splits",
)

function fileFor(dir: string, id: string): string {
  // The id comes from state, but check again: it becomes part of a path.
  if (!ID_PATTERN.test(id)) throw new UsageError(`Not a splits file name: "${id}".`)
  return join(dir, `${id}.splits.json`)
}

const isTime = (value: unknown) =>
  value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0)

/** Whether a parsed file has the shape `splits.schema.json` describes. */
function valid(body: unknown): body is SplitsFile {
  const file = body as Partial<SplitsFile> | null
  if (file?.version !== 1 || !Array.isArray(file.attempts)) return false
  if (!Array.isArray(file.segments)) return false
  const attemptsOk = file.attempts.every(
    (a) => Number.isInteger(a?.id) && a.id > 0 && isTime(a.ms) && isTime(a.pauseMs),
  )
  const segmentsOk = file.segments.every(
    (s) =>
      typeof s?.name === "string" &&
      isTime(s.pb) &&
      isTime(s.best) &&
      typeof s.history === "object" &&
      s.history !== null &&
      Object.values(s.history).every(isTime),
  )
  return attemptsOk && segmentsOk
}

/** Reads `splits/<id>.splits.json`, or null when there is none yet. */
export function readSplits(dir: string, id: string): SplitsFile | null {
  const file = fileFor(dir, id)
  if (!existsSync(file)) return null
  let body: unknown
  try {
    body = JSON.parse(readFileSync(file, "utf8"))
  } catch {
    body = undefined
  }
  if (!valid(body))
    throw new UsageError(`${splitsPath(id)} is not a valid splits file.`)
  return body
}

/** Writes the file through a temporary one, so a crash can't leave half of it. */
export function writeSplits(dir: string, id: string, splits: SplitsFile): void {
  const file = fileFor(dir, id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(`${file}.tmp`, JSON.stringify(splits, null, 2) + "\n")
  renameSync(`${file}.tmp`, file)
}

/**
 * Puts the splits file's PB and golds in state, where the HUD can read them. A
 * broken file leaves no comparison and a warning to show.
 */
export function withComparison(
  state: State,
  dir: string,
): { state: State; warning: string } {
  const { id } = state.run
  let comparison = null
  let warning = ""
  try {
    const file = id === null ? null : readSplits(dir, id)
    comparison =
      file?.segments.map(({ name, pb, best }) => ({ name, pb, best })) ?? null
  } catch (error) {
    if (!(error instanceof UsageError)) throw error
    warning = ` ${error.message} No comparison until it is fixed or removed.`
  }
  return { state: { ...state, run: { ...state.run, comparison } }, warning }
}

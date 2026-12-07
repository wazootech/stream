// The commands that read or write a splits file, shared by the CLI and the dashboard.
import { applyCommand } from "../commands.ts"
import { applyPlan, parsePlan } from "../plan.ts"
import { formatSplit } from "../splits.ts"
import { UsageError } from "../state.ts"
import type { CommandResult, State } from "../state.ts"
import { applySegments, parseSegmentList } from "../segment-list.ts"
import { splitsPath } from "./describe.ts"
import { readSplits, withComparison, writeSplits } from "./file.ts"
import { idFromFileName } from "./id.ts"
import { sameRoute } from "./times.ts"
import { applyAttempt, emptySplits } from "./update.ts"

/** Writes the pending attempt to its splits file, creating the file the first time. */
function save(state: State, dir: string): CommandResult {
  const pending = state.run.pending
  if (!pending) return { state, message: "No attempt to save." }
  const path = splitsPath(pending.id)
  const file = readSplits(dir, pending.id) ?? emptySplits(pending.names)
  if (!sameRoute(file.segments, pending.names)) {
    throw new UsageError(
      `The attempt's tasks don't match ${path}. Discard it, or rename or delete that file.`,
    )
  }
  const next = applyAttempt(file, pending)
  writeSplits(dir, pending.id, next)
  const cleared = { ...state, run: { ...state.run, pending: null } }
  const golds = next.segments.filter((s, i) => s.best !== file.segments[i].best).length
  const pb = next.segments.at(-1)?.pb ?? null
  const notes = [`${golds} new gold${golds === 1 ? "" : "s"}`]
  if (pb !== null && pb !== file.segments.at(-1)?.pb)
    notes.push(`new PB ${formatSplit(pb)}`)
  return {
    state: withComparison(cleared, dir).state,
    message: `Saved attempt ${next.attempts.length} to ${path}: ${notes.join(", ")}.`,
  }
}

/** `splits save` or `splits discard`. */
export function splitsCommand(
  state: State,
  args: string[],
  dir: string,
): CommandResult {
  if (args.length === 1 && args[0] === "save") return save(state, dir)
  if (args.length === 1 && args[0] === "discard") {
    if (!state.run.pending) return { state, message: "No attempt to discard." }
    const run = { ...state.run, pending: null }
    return { state: { ...state, run }, message: "Discarded the attempt." }
  }
  throw new UsageError("Usage: splits save | splits discard")
}

/** Runs one command; `splits` needs the splits folder, the rest are pure. */
export function runArgv(state: State, argv: string[], dir: string): CommandResult {
  if (argv[0] === "splits") return splitsCommand(state, argv.slice(1), dir)
  return applyCommand(state, argv)
}

function compared(result: CommandResult, dir: string): CommandResult {
  const { state, warning } = withComparison(result.state, dir)
  return { state, message: result.message + warning }
}

/** Loads a plan file's text. `name` is its file name, the default splits file name. */
export function loadPlan(state: State, raw: string, name: string | null, dir: string) {
  const plan = parsePlan(raw)
  const id = plan.id ?? idFromFileName(name) ?? undefined
  return compared(applyPlan(state, { ...plan, id }), dir)
}

/** Loads the segments from a file's text: a JSON list, or a plan's segments. */
export function loadSegments(
  state: State,
  raw: string,
  name: string | null,
  dir: string,
) {
  const list = parseSegmentList(raw)
  const id = list.id ?? idFromFileName(name)
  return compared(applySegments(state, list.segments, id), dir)
}

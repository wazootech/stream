import { readFileSync } from "node:fs"
import { basename } from "node:path"
import { describe, USAGE } from "./commands.ts"
import { defaultSplitsDir } from "./run/file.ts"
import { loadPlan, loadSegments, runArgv } from "./run/session.ts"
import { loadState, saveState, UsageError } from "./state.ts"
import type { CommandResult } from "./state.ts"

const argv = process.argv.slice(2)

function readPlanFile(path: string | undefined, usage: string): string {
  if (!path) throw new UsageError(usage)
  try {
    return readFileSync(path, "utf8")
  } catch {
    throw new UsageError(`Can't read ${path}.`)
  }
}

/** `load` and `task load` read from disk, so they live here, not in the pure reducer. */
function run(): CommandResult {
  if (argv[0] === "load") {
    const raw = readPlanFile(argv[1], "Usage: load <plan.json>")
    return loadPlan(loadState(), raw, basename(argv[1]), defaultSplitsDir)
  }
  if (argv[0] === "task" && argv[1] === "load") {
    const raw = readPlanFile(argv[2], "Usage: task load <tasks.json>")
    return loadSegments(loadState(), raw, basename(argv[2]), defaultSplitsDir)
  }
  return runArgv(loadState(), argv, defaultSplitsDir)
}

if (argv[0] === "help" || argv[0] === "--help" || argv[0] === "-h") {
  console.log(USAGE)
} else {
  try {
    const { state, message } = run()
    const readOnly = argv[0] === "status" || argv.length === 0
    if (readOnly) {
      console.log(message)
    } else {
      const saved = saveState(state)
      console.log(`${message}\n\n${describe(saved)}`)
    }
  } catch (error) {
    if (error instanceof UsageError) {
      console.error(error.message)
      process.exitCode = 1
    } else {
      throw error
    }
  }
}

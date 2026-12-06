import { readFileSync } from "node:fs"
import { applyCommand, describe, USAGE } from "./commands.ts"
import { applyPlan, parsePlan } from "./plan.ts"
import { loadState, saveState, UsageError } from "./state.ts"
import type { CommandResult } from "./state.ts"

const argv = process.argv.slice(2)

/** `load <file>` reads from disk, so it lives here rather than in the pure reducer. */
function run(): CommandResult {
  if (argv[0] !== "load") return applyCommand(loadState(), argv)
  if (!argv[1]) throw new UsageError("Usage: load <plan.json>")
  let raw: string
  try {
    raw = readFileSync(argv[1], "utf8")
  } catch {
    throw new UsageError(`Can't read ${argv[1]}.`)
  }
  return applyPlan(loadState(), parsePlan(raw))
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

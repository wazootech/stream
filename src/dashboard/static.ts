import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..")

const HTML = "text/html; charset=utf-8"
const CSS = "text/css; charset=utf-8"
const JS = "text/javascript; charset=utf-8"
const JSON_TYPE = "application/json; charset=utf-8"

/** Everything the server serves from disk. Request paths are never joined. */
export const ASSETS = new Map<string, [file: string, type: string]>([
  ["/", ["dashboard/index.html", HTML]],
  ["/dashboard.css", ["dashboard/dashboard.css", CSS]],
  ["/api.js", ["dashboard/api.js", JS]],
  ["/app.js", ["dashboard/app.js", JS]],
  ["/confirm.js", ["dashboard/confirm.js", JS]],
  ["/layout.js", ["dashboard/layout.js", JS]],
  ["/upload.js", ["dashboard/upload.js", JS]],
  ["/segments.js", ["dashboard/segments.js", JS]],
  ["/view.js", ["dashboard/view.js", JS]],
  // Shared with the overlays: the palette, the clock helpers, and run comparison.
  ["/compare.js", ["overlays/compare.js", JS]],
  ["/session.css", ["overlays/session.css", CSS]],
  ["/session.js", ["overlays/session.js", JS]],
])

/** The layout in git, and the gitignored one that overrides it on this machine. */
export const LAYOUT_FILES = ["dashboard/layout.local.json", "dashboard/layout.json"]

export function readAsset(
  path: string,
  dir: string = root,
): { type: string; body: Buffer } | null {
  if (path === "/layout.json") {
    const file = LAYOUT_FILES.map((f) => join(dir, f)).find((f) => existsSync(f))
    return file ? { type: JSON_TYPE, body: readFileSync(file) } : null
  }
  const asset = ASSETS.get(path)
  if (!asset) return null
  const [file, type] = asset
  return { type, body: readFileSync(join(root, file)) }
}

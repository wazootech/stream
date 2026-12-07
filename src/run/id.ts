import { basename } from "node:path"

/** A splits file name: safe on every OS and never a path. */
export const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

/**
 * The splits file name for a plan or segment file, from its file name: the stem with
 * anything unsafe turned into dashes. Null when nothing usable is left.
 */
export function idFromFileName(name: string | null | undefined): string | null {
  if (!name) return null
  const stem = basename(name.replaceAll("\\", "/")).replace(/\.json$/i, "")
  const id = stem
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[^A-Za-z0-9]+/, "")
    .slice(0, 64)
  return ID_PATTERN.test(id) ? id : null
}

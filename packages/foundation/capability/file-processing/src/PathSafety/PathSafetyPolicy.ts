/**
 * Pure path-containment policy.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual, flow } from "effect/Function"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { PathSafetyError } from "./PathSafety.errors.ts"

const isWindowsStyleRoot = (root: string): boolean =>
  Str.startsWith("\\")(root) || Eq.equals(Str.slice(1, 3)(root), ":\\") || Eq.equals(Str.slice(1, 3)(root), ":/")

const normalizeForComparison = (input: { readonly value: string; readonly windowsStyle: boolean }): string => {
  const forward = input.windowsStyle ? Str.replaceAll("\\", "/")(input.value) : input.value
  return Str.length(forward) > 1 && Str.endsWith("/")(forward)
    ? Str.slice(0, Str.length(forward) - 1)(forward)
    : forward
}

const segmentsOf: (normalized: string) => ReadonlyArray<string> = flow(Str.split("/"), A.filter(Str.isNonEmpty))

const containedBy = (input: { readonly root: string; readonly candidate: string }): boolean => {
  const rootPrefix = Str.endsWith("/")(input.root) ? input.root : `${input.root}/`
  return Eq.equals(input.candidate, input.root) || Str.startsWith(rootPrefix)(input.candidate)
}

/**
 * Pure containment check for two already-resolved absolute paths.
 *
 * **Details**
 *
 * Returns `true` when `candidate` is the root itself or a descendant of it. This consults no filesystem; it only
 * compares canonicalized strings, so the caller must pass paths that have already been resolved. Windows drive and
 * backslash roots normalize Windows separators, while a root beginning with `/` uses POSIX semantics and treats a
 * backslash as a literal filename character. A `..` segment surviving in `candidate` always fails containment.
 * Filesystem operations use their platform `Path` service rather than this style-inference helper.
 *
 * **Example** (Compare contained absolute paths)
 *
 * ```ts
 * import { isPathWithinRoot } from "@beep/file-processing/PathSafety/PathSafetyPolicy"
 *
 * isPathWithinRoot("/srv/data", "/srv/data/file.txt") // => true
 * isPathWithinRoot("/srv/data", "/srv/data-evil") // => false
 * isPathWithinRoot("/srv/data", "/etc/passwd") // => false
 * ```
 *
 * @category predicates
 */
export const isPathWithinRoot: {
  /**
   * Data-first: check `candidate` against `root`.
   *
   * **Example** (Data-first containment)
   *
   * ```ts
   * import { isPathWithinRoot } from "@beep/file-processing/PathSafety/PathSafetyPolicy"
   *
   * isPathWithinRoot("/srv/data", "/srv/data/a.txt") // => true
   * ```
   *
   * @category predicates
   */
  (root: string, candidate: string): boolean
  /**
   * Data-last: a predicate over a root for one candidate.
   *
   * **Example** (Data-last containment)
   *
   * ```ts
   * import { isPathWithinRoot } from "@beep/file-processing/PathSafety/PathSafetyPolicy"
   *
   * isPathWithinRoot("/srv/data/a.txt")("/srv/data") // => true
   * ```
   *
   * @category predicates
   */
  (candidate: string): (root: string) => boolean
} = dual(2, (root: string, candidate: string): boolean => {
  const windowsStyle = isWindowsStyleRoot(root)
  const normalizedRoot = normalizeForComparison({ value: root, windowsStyle })
  const normalizedCandidate = normalizeForComparison({ value: candidate, windowsStyle })

  return (
    !A.some(segmentsOf(normalizedCandidate), Eq.equals("..")) &&
    containedBy({ root: normalizedRoot, candidate: normalizedCandidate })
  )
})

/**
 * Pure, fail-closed validation for an already-resolved candidate path.
 *
 * **Details**
 *
 * Returns `Result.succeed(candidate)` when the candidate is contained by the root and `Result.fail(PathSafetyError)`
 * otherwise. No filesystem access is performed, so symlink resolution is the caller's responsibility; use this only
 * on paths already canonicalized (for example the output of `resolvePathWithinRoot`, or a `Path.resolve` result you
 * trust).
 *
 * **Example** (Validate a contained resolved path)
 *
 * ```ts
 * import { validateResolvedPath } from "@beep/file-processing/PathSafety/PathSafetyPolicy"
 * import * as Result from "effect/Result"
 *
 * Result.isSuccess(validateResolvedPath({ root: "/srv/data", candidate: "/srv/data/a.txt" })) // => true
 * Result.isFailure(validateResolvedPath({ root: "/srv/data", candidate: "/etc/passwd" })) // => true
 * ```
 *
 * @category converting
 */
export const validateResolvedPath = (options: {
  readonly root: string
  readonly candidate: string
}): Result.Result<string, PathSafetyError> =>
  isPathWithinRoot(options.root, options.candidate)
    ? Result.succeed(options.candidate)
    : Result.fail(
        PathSafetyError.escapesRoot({
          root: options.root,
          candidate: options.candidate,
          resolved: options.candidate
        })
      )

/**
 * Allocate a private directory for a run. Check existing path components before creating a descendant.
 *
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"

/** Check that a capture location has no repository ancestor.
 * @category programs
 */
export const outsideGit = Effect.fn("Map.outsideGit")(function* (
  dir: string
): Effect.fn.Return<void, PlatformError.PlatformError | string, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  let current = dir
  while (true) {
    const hasMarker = yield* fs.exists(paths.join(current, ".git"))
    const bare =
      (yield* fs.exists(paths.join(current, "HEAD"))) &&
      (yield* fs.exists(paths.join(current, "objects"))) &&
      (yield* fs.exists(paths.join(current, "refs")))
    if (hasMarker || bare || paths.basename(current) === ".git") {
      return yield* Effect.fail("Choose a raw capture folder outside every Git repository.")
    }
    const parent = paths.dirname(current)
    if (current === parent) return
    current = parent
  }
})

/** Resolve the configured raw root against the target file and exclude repository paths.
 * @category programs
 */
export const rawRoot = Effect.fn("Map.rawRoot")(function* (input: {
  readonly raw: string
  readonly targetDirectory: string
}): Effect.fn.Return<string, PlatformError.PlatformError | string, FileSystem.FileSystem | Path.Path> {
  const paths = yield* Path.Path
  const configured = Str.startsWith(input.raw, "~/") ? paths.join(homedir(), Str.slice(input.raw, 2)) : input.raw
  const root = paths.resolve(input.targetDirectory, configured)
  yield* outsideGit(root)
  return root
})

/**
 * Resolve and create an external storage directory after checking its existing ancestors.
 *
 * @category programs
 */
export const externalDirectory = Effect.fn("Map.externalDirectory")(function* (input: {
  readonly raw: string
  readonly targetDirectory: string
}): Effect.fn.Return<string, PlatformError.PlatformError | string, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const root = yield* rawRoot(input)
  let existing = root
  while (!(yield* fs.exists(existing))) existing = paths.dirname(existing)
  const physicalParent = yield* fs.realPath(existing)
  const physical = paths.resolve(physicalParent, paths.relative(existing, root))
  yield* outsideGit(physical)
  yield* fs.makeDirectory(physical, { recursive: true, mode: 0o700 })
  const resolved = yield* fs.realPath(physical)
  yield* outsideGit(resolved)
  return resolved
})

/** Allocate a fresh owner-only directory inside the configured external root.
 * @category programs
 */
export const makeRawFolder = Effect.fn("Map.makeRawFolder")(function* (input: {
  readonly raw: string
  readonly targetDirectory: string
}): Effect.fn.Return<string, PlatformError.PlatformError | string, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const directory = yield* externalDirectory(input)
  return yield* fs.makeTempDirectory({ directory, prefix: "run-" })
})

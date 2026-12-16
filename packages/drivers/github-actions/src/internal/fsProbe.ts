/**
 * Probes of the file system that installers and cache keys share: what is at a path, whether a failure carries an
 * errno code, whether a relative path leaves its root, and where a destination that may not exist yet really lands.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

/**
 * The entry's type, or `undefined` when nothing readable is there. Absence and unreadability collapse together on
 * purpose: every caller's next move (reinstall, write the shim, fail as an unexpected layout) is the same for both.
 *
 * @category programs
 */
export const typeAt: {
  /**
   * Data-first: the file system and the path.
   *
   * **Example** (Treat an unreadable path as absent)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as FileSystem from "effect/FileSystem"
   *
   * import { typeAt } from "./fsProbe.ts"
   *
   * Effect.runSync(typeAt(FileSystem.makeNoop({}), "/missing")) // => undefined
   * ```
   */
  (fs: FileSystem.FileSystem, path: string): Effect.Effect<FileSystem.File.Type | undefined>
  /**
   * Data-last: the path, giving a function of the file system.
   *
   * **Example** (Probe a path in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as FileSystem from "effect/FileSystem"
   *
   * import { typeAt } from "./fsProbe.ts"
   *
   * Effect.runSync(typeAt("/missing")(FileSystem.makeNoop({}))) // => undefined
   * ```
   */
  (path: string): (fs: FileSystem.FileSystem) => Effect.Effect<FileSystem.File.Type | undefined>
} = dual(2, (fs: FileSystem.FileSystem, path: string): Effect.Effect<FileSystem.File.Type | undefined> =>
  fs.stat(path).pipe(
    Effect.option,
    Effect.map(
      O.match({
        onNone: (): FileSystem.File.Type | undefined => undefined,
        onSome: (info) => info.type
      })
    )
  )
)

/**
 * Whether a thrown value is a Node errno error with the given code. The platform's `SystemError` keeps the raw
 * exception as its `cause`, and codes it maps to no named tag (`EXDEV`, `ESRCH`) are only recoverable from there.
 *
 * @category predicates
 */
export const isErrno: {
  /**
   * Data-first: the thrown value and the code.
   *
   * **Example** (Recognize a cross-device errno)
   *
   * ```ts
   * import { isErrno } from "./fsProbe.ts"
   *
   * isErrno({ code: "EXDEV" }, "EXDEV") // => true
   * ```
   */
  (cause: unknown, code: string): boolean
  /**
   * Data-last: the code, giving a predicate of the thrown value.
   *
   * **Example** (Recognize a cross-device errno in a pipe)
   *
   * ```ts
   * import { isErrno } from "./fsProbe.ts"
   *
   * isErrno("EXDEV")({ code: "ENOENT" }) // => false
   * ```
   */
  (code: string): (cause: unknown) => boolean
} = dual(2, (cause: unknown, code: string): boolean => P.hasProperty(cause, "code") && cause.code === code)

/**
 * Whether a `path.relative(root, target)` answer leaves `root`: the root itself, its parent, anything under its
 * parent, or another drive.
 *
 * @category predicates
 */
export const escapesRoot: {
  /**
   * Data-first: the path service and the relative answer.
   *
   * **Example** (Reject an escaping relative path)
   *
   * ```ts
   * import * as Path from "effect/Path"
   * import * as Effect from "effect/Effect"
   *
   * import { escapesRoot } from "./fsProbe.ts"
   *
   * const path = Path.Path.pipe(Effect.service, Effect.provide(Path.layer), Effect.runSync)
   * escapesRoot(path, "../outside") // => true
   * ```
   */
  (path: Path.Path, relative: string): boolean
  /**
   * Data-last: the relative answer, giving a predicate of the path service.
   *
   * **Example** (Accept a path below the root)
   *
   * ```ts
   * import * as Path from "effect/Path"
   * import * as Effect from "effect/Effect"
   *
   * import { escapesRoot } from "./fsProbe.ts"
   *
   * const path = Path.Path.pipe(Effect.service, Effect.provide(Path.layer), Effect.runSync)
   * escapesRoot("bin/tool")(path) // => false
   * ```
   */
  (relative: string): (path: Path.Path) => boolean
} = dual(
  2,
  (path: Path.Path, relative: string): boolean =>
    Str.isEmpty(relative) || relative === ".." || Str.startsWith(`..${path.sep}`)(relative) || path.isAbsolute(relative)
)

/**
 * Resolve a destination that may not exist yet through its nearest existing ancestor, without following a dangling
 * link: a missing name resolves as its real parent joined with the name, and a missing path that is itself a link
 * keeps the `NotFound` failure.
 *
 * **Example** (Build a resolver over the platform services)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as FileSystem from "effect/FileSystem"
 * import * as Path from "effect/Path"
 *
 * import { realDestination } from "./fsProbe.ts"
 *
 * const path = Path.Path.pipe(Effect.service, Effect.provide(Path.layer), Effect.runSync)
 * const resolve = realDestination({ fs: FileSystem.makeNoop({}), path })
 * Effect.isEffect(resolve("/missing/file")) // => true
 * ```
 *
 * @category constructors
 */
export const realDestination = (services: {
  readonly fs: FileSystem.FileSystem
  readonly path: Path.Path
}): ((file: string) => Effect.Effect<string, PlatformError.PlatformError>) => {
  const { fs, path } = services
  const resolve = Effect.fnUntraced(function* (file: string): Effect.fn.Return<string, PlatformError.PlatformError> {
    return yield* fs.realPath(file).pipe(
      Effect.catchReason(
        "PlatformError",
        "NotFound",
        Effect.fnUntraced(function* (
          _reason: PlatformError.SystemError,
          error: PlatformError.PlatformError
        ): Effect.fn.Return<string, PlatformError.PlatformError> {
          const link = yield* Effect.option(fs.readLink(file))
          const parent = path.dirname(file)
          if (O.isSome(link) || parent === file) {
            return yield* error
          }
          const resolved = yield* resolve(parent)
          return path.join(resolved, path.basename(file))
        })
      )
    )
  })
  return resolve
}

/**
 * The entry's metadata, `Option.none()` only for a provable `NotFound`: every other stat failure (permission denied,
 * a broken mount) stays a failure, because a caller that read it as absence would act on state it could not see.
 *
 * @category programs
 */
export const statIfPresent: {
  /**
   * Data-first: the file system and the path.
   *
   * **Example** (Probe a path that may be absent)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as FileSystem from "effect/FileSystem"
   *
   * import { statIfPresent } from "./fsProbe.ts"
   *
   * Effect.isEffect(statIfPresent(FileSystem.makeNoop({}), "/missing")) // => true
   * ```
   */
  (fs: FileSystem.FileSystem, path: string): Effect.Effect<O.Option<FileSystem.File.Info>, PlatformError.PlatformError>
  /**
   * Data-last: the path, giving a function of the file system.
   *
   * **Example** (Probe a path in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as FileSystem from "effect/FileSystem"
   *
   * import { statIfPresent } from "./fsProbe.ts"
   *
   * Effect.isEffect(statIfPresent("/missing")(FileSystem.makeNoop({}))) // => true
   * ```
   */
  (
    path: string
  ): (fs: FileSystem.FileSystem) => Effect.Effect<O.Option<FileSystem.File.Info>, PlatformError.PlatformError>
} = dual(
  2,
  (
    fs: FileSystem.FileSystem,
    path: string
  ): Effect.Effect<O.Option<FileSystem.File.Info>, PlatformError.PlatformError> =>
    fs.stat(path).pipe(
      Effect.asSome,
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone)
    )
)

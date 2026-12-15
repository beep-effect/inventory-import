/**
 * Filesystem-backed path-safety operations.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type { PlatformError } from "effect/PlatformError"
import * as Str from "effect/String"

import { PathSafetyError } from "./PathSafety.errors.ts"

interface Platform {
  readonly fs: FileSystem.FileSystem
  readonly path: Path.Path
}

/**
 * Check resolved absolute paths for containment with the active platform's path semantics.
 *
 * **Details**
 *
 * The caller must resolve both paths before comparison. This predicate uses `Path.relative`, so separator, drive, and
 * case behavior comes from the active platform instead of string-style inference.
 *
 * **Example** (Check a resolved descendant)
 *
 * ```ts
 * import { isResolvedPathWithinRoot } from "@beep/file-processing/PathSafety/PathSafetyService"
 * import * as Effect from "effect/Effect"
 * import * as Path from "effect/Path"
 *
 * const contained = Path.Path.pipe(
 *   Effect.map((path) => isResolvedPathWithinRoot(path, { root: "/srv/data", candidate: "/srv/data/file.txt" })),
 *   Effect.provide(Path.layer),
 *   Effect.runSync
 * )
 * contained // => true
 * ```
 *
 * @category predicates
 */
export const isResolvedPathWithinRoot: {
  /**
   * Data-last: a predicate over a `Path` service for one root and candidate.
   *
   * **Example** (Data-last containment)
   *
   * ```ts
   * import { isResolvedPathWithinRoot } from "@beep/file-processing/PathSafety/PathSafetyService"
   * import * as Effect from "effect/Effect"
   * import * as Path from "effect/Path"
   *
   * const escapes = Path.Path.pipe(
   *   Effect.map(isResolvedPathWithinRoot({ root: "/srv/data", candidate: "/etc/passwd" })),
   *   Effect.provide(Path.layer),
   *   Effect.runSync
   * )
   * escapes // => false
   * ```
   *
   * @category predicates
   */
  (options: { readonly root: string; readonly candidate: string }): (path: Path.Path) => boolean
  /**
   * Data-first: check a root and candidate with a `Path` service.
   *
   * **Example** (Data-first containment)
   *
   * ```ts
   * import { isResolvedPathWithinRoot } from "@beep/file-processing/PathSafety/PathSafetyService"
   * import * as Effect from "effect/Effect"
   * import * as Path from "effect/Path"
   *
   * const itself = Path.Path.pipe(
   *   Effect.map((path) => isResolvedPathWithinRoot(path, { root: "/srv/data", candidate: "/srv/data" })),
   *   Effect.provide(Path.layer),
   *   Effect.runSync
   * )
   * itself // => true
   * ```
   *
   * @category predicates
   */
  (path: Path.Path, options: { readonly root: string; readonly candidate: string }): boolean
} = dual(2, (path: Path.Path, options: { readonly root: string; readonly candidate: string }): boolean => {
  const relative = path.relative(options.root, options.candidate)
  return (
    Eq.equals(relative, "") ||
    (!path.isAbsolute(relative) && !Eq.equals(relative, "..") && !Str.startsWith(`..${path.sep}`)(relative))
  )
})

const canonicalizeRoot = (input: {
  readonly fs: FileSystem.FileSystem
  readonly root: string
  readonly candidate: string
}): Effect.Effect<string, PathSafetyError> =>
  input.fs
    .realPath(input.root)
    .pipe(
      Effect.mapError((cause) =>
        PathSafetyError.rootNotResolvable({ root: input.root, candidate: input.candidate, cause })
      )
    )

interface AncestorWalk extends Platform {
  readonly current: string
  readonly suffix: ReadonlyArray<string>
}

const tryRealPath = (input: { readonly fs: FileSystem.FileSystem; readonly target: string }) =>
  input.fs.realPath(input.target).pipe(Effect.asSome, Effect.orElseSucceed(O.none<string>))

const stepToParent = (walk: AncestorWalk): Effect.Effect<string, PlatformError> => {
  const parent = walk.path.dirname(walk.current)
  return Eq.equals(parent, walk.current)
    ? walk.fs.realPath(walk.current)
    : walkToExistingAncestor({
        fs: walk.fs,
        path: walk.path,
        current: parent,
        suffix: A.prepend(walk.suffix, walk.path.basename(walk.current))
      })
}

const walkToExistingAncestor: (walk: AncestorWalk) => Effect.Effect<string, PlatformError> = Effect.fnUntraced(
  function* (walk): Effect.fn.Return<string, PlatformError> {
    const resolved = yield* tryRealPath({ fs: walk.fs, target: walk.current })
    return yield* O.match(resolved, {
      onNone: () => stepToParent(walk),
      onSome: (real) =>
        Effect.succeed(A.isReadonlyArrayNonEmpty(walk.suffix) ? walk.path.join(real, ...walk.suffix) : real)
    })
  }
)

const resolveCandidateWithinCanonicalRoot: (
  input: Platform & { readonly canonicalRoot: string; readonly candidate: string }
) => Effect.Effect<string, PathSafetyError> = Effect.fnUntraced(function* (input): Effect.fn.Return<
  string,
  PathSafetyError
> {
  const { candidate, canonicalRoot, fs, path } = input
  if (!path.isAbsolute(canonicalRoot)) {
    return yield* PathSafetyError.canonicalRootNotAbsolute({ root: canonicalRoot, candidate })
  }

  const anchored = path.resolve(canonicalRoot, candidate)
  const canonicalCandidate = yield* walkToExistingAncestor({ fs, path, current: anchored, suffix: A.empty() }).pipe(
    Effect.mapError((cause) => PathSafetyError.candidateNotResolvable({ root: canonicalRoot, candidate, cause }))
  )

  if (!isResolvedPathWithinRoot(path, { root: canonicalRoot, candidate: canonicalCandidate })) {
    return yield* PathSafetyError.escapesRoot({
      root: canonicalRoot,
      candidate,
      resolved: canonicalCandidate
    })
  }

  return canonicalCandidate
})

/**
 * Resolve a candidate path against an allowed root and fail closed if it escapes.
 *
 * **Details**
 *
 * The root is canonicalized with `FileSystem.realPath`, then the candidate is resolved relative to that canonical root
 * (`Path.resolve`) and itself canonicalized, following symlinks. The deepest existing ancestor is canonicalized so that
 * not-yet-created write targets are still checked: a missing leaf does not bypass the guard because its real parent is
 * resolved and the unresolved suffix is re-joined and re-validated. The final real path is rejected (typed
 * `PathSafetyError`) unless it is contained by the canonical root.
 *
 * This succeeds with the canonical absolute path that callers should use for the actual read or write.
 *
 * **Gotchas**
 *
 * Non-regular/device-file rejection is out of scope and left to callers.
 *
 * **Example** (Resolve a candidate under a root)
 *
 * ```ts
 * import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
 * import * as NodePath from "@effect/platform-node/NodePath"
 * import { resolvePathWithinRoot } from "@beep/file-processing/PathSafety/PathSafetyService"
 * import * as Effect from "effect/Effect"
 * import * as FileSystem from "effect/FileSystem"
 * import * as Layer from "effect/Layer"
 * import * as Str from "effect/String"
 *
 * const program = Effect.gen(function* () {
 *   const fs = yield* FileSystem.FileSystem
 *   const root = yield* fs.makeTempDirectoryScoped()
 *   yield* fs.writeFileString(`${root}/README.md`, "hello")
 *   const resolved = yield* resolvePathWithinRoot({ root, candidate: "README.md" })
 *   return Str.endsWith("/README.md")(resolved)
 * })
 *
 * const nodeLayer = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer)
 * await Effect.runPromise(program.pipe(Effect.scoped, Effect.provide(nodeLayer))) // => true
 * ```
 *
 * @category programs
 */
export const resolvePathWithinRoot: (options: {
  readonly root: string
  readonly candidate: string
}) => Effect.Effect<string, PathSafetyError, FileSystem.FileSystem | Path.Path> = Effect.fn(
  "PathSafety.resolvePathWithinRoot"
)(function* (options): Effect.fn.Return<string, PathSafetyError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  const canonicalRoot = yield* canonicalizeRoot({ fs, root: options.root, candidate: options.candidate })

  return yield* resolveCandidateWithinCanonicalRoot({ fs, path, canonicalRoot, candidate: options.candidate })
})

/**
 * Resolve a candidate beneath a root that the caller already canonicalized.
 *
 * **Details**
 *
 * Unlike `resolvePathWithinRoot`, this guard deliberately does not call `FileSystem.realPath` on `canonicalRoot`. This
 * lets a long-lived service pin its authority boundary during layer construction: if the lexical root is later
 * replaced by a symlink, the candidate canonicalizes outside the pinned root and is rejected instead of silently
 * transferring authority.
 *
 * The caller must supply an absolute path previously returned by `FileSystem.realPath`. Candidate paths and their
 * deepest existing ancestors are still canonicalized on every invocation.
 *
 * **Example** (Resolve under a pinned root)
 *
 * ```ts
 * import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
 * import * as NodePath from "@effect/platform-node/NodePath"
 * import { resolvePathWithinCanonicalRoot } from "@beep/file-processing/PathSafety/PathSafetyService"
 * import * as Effect from "effect/Effect"
 * import * as FileSystem from "effect/FileSystem"
 * import * as Layer from "effect/Layer"
 * import * as Str from "effect/String"
 *
 * const program = Effect.gen(function* () {
 *   const fs = yield* FileSystem.FileSystem
 *   const canonicalRoot = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(fs.realPath))
 *   yield* fs.writeFileString(`${canonicalRoot}/README.md`, "hello")
 *   const resolved = yield* resolvePathWithinCanonicalRoot({ canonicalRoot, candidate: "README.md" })
 *   return Str.startsWith(canonicalRoot)(resolved)
 * })
 *
 * const nodeLayer = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer)
 * await Effect.runPromise(program.pipe(Effect.scoped, Effect.provide(nodeLayer))) // => true
 * ```
 *
 * @category programs
 */
export const resolvePathWithinCanonicalRoot: (options: {
  readonly canonicalRoot: string
  readonly candidate: string
}) => Effect.Effect<string, PathSafetyError, FileSystem.FileSystem | Path.Path> = Effect.fn(
  "PathSafety.resolvePathWithinCanonicalRoot"
)(function* (options): Effect.fn.Return<string, PathSafetyError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  return yield* resolveCandidateWithinCanonicalRoot({
    fs,
    path,
    canonicalRoot: options.canonicalRoot,
    candidate: options.candidate
  })
})

interface AtomicWrite extends Platform {
  readonly canonicalRoot: string
  readonly candidate: string
  readonly bytes: Uint8Array
}

const writeAndPromote: (
  input: AtomicWrite & { readonly checkedTargetDirectory: string; readonly temporaryDirectory: string }
) => Effect.Effect<string, PathSafetyError | PlatformError> = Effect.fnUntraced(function* (input): Effect.fn.Return<
  string,
  PathSafetyError | PlatformError
> {
  const { bytes, candidate, canonicalRoot, fs, path } = input
  const checkedTemporaryDirectory = yield* resolveCandidateWithinCanonicalRoot({
    fs,
    path,
    canonicalRoot: input.checkedTargetDirectory,
    candidate: input.temporaryDirectory
  })
  const temporaryPath = path.join(checkedTemporaryDirectory, "payload")

  yield* fs.writeFile(temporaryPath, bytes, { flag: "wx", mode: 0o600 })

  const finalTarget = yield* resolveCandidateWithinCanonicalRoot({ fs, path, canonicalRoot, candidate })
  yield* fs.rename(temporaryPath, finalTarget)
  return finalTarget
})

const removeTemporaryDirectory = (input: {
  readonly fs: FileSystem.FileSystem
  readonly temporaryDirectory: string
  readonly committed: boolean
}): Effect.Effect<void, PlatformError> => {
  const cleanup = input.fs.remove(input.temporaryDirectory, { force: true, recursive: true })
  return input.committed
    ? cleanup.pipe(
        Effect.catch(() =>
          Effect.logWarning(
            "Failed to remove a committed atomic-write temporary directory; the target remains committed."
          )
        )
      )
    : cleanup
}

const writeWithinCanonicalRootAtomically: (
  input: AtomicWrite
) => Effect.Effect<string, PathSafetyError | PlatformError> = Effect.fnUntraced(function* (input): Effect.fn.Return<
  string,
  PathSafetyError | PlatformError
> {
  const { candidate, canonicalRoot, fs, path } = input
  const initialTarget = yield* resolveCandidateWithinCanonicalRoot({ fs, path, canonicalRoot, candidate })
  const initialTargetDirectory = yield* resolveCandidateWithinCanonicalRoot({
    fs,
    path,
    canonicalRoot,
    candidate: path.dirname(initialTarget)
  })

  yield* fs.makeDirectory(initialTargetDirectory, { recursive: true })

  const checkedTarget = yield* resolveCandidateWithinCanonicalRoot({ fs, path, canonicalRoot, candidate })
  const checkedTargetDirectory = yield* resolveCandidateWithinCanonicalRoot({
    fs,
    path,
    canonicalRoot,
    candidate: path.dirname(checkedTarget)
  })

  const writeExit = yield* Effect.acquireUseRelease(
    fs.makeTempDirectory({
      directory: checkedTargetDirectory,
      prefix: `.${path.basename(checkedTarget)}.tmp-`
    }),
    (temporaryDirectory) => Effect.exit(writeAndPromote({ ...input, checkedTargetDirectory, temporaryDirectory })),
    (temporaryDirectory, exit) =>
      removeTemporaryDirectory({
        fs,
        temporaryDirectory,
        committed: Exit.isSuccess(exit) && Exit.isSuccess(exit.value)
      })
  )
  return yield* writeExit
})

/**
 * Write bytes atomically beneath a root that the caller already canonicalized.
 *
 * **Details**
 *
 * This is the mutation counterpart to `resolvePathWithinCanonicalRoot`: it never re-canonicalizes `canonicalRoot`, so a
 * long-lived service does not transfer its authority if the configured root path is later replaced by a symlink. All
 * candidate, parent, temporary-directory, and pre-rename containment checks still run.
 *
 * The caller must supply an absolute path previously returned by `FileSystem.realPath`. Cleanup failure after a
 * committed rename is logged without changing the successful result.
 *
 * **Example** (Write atomically under a pinned root)
 *
 * ```ts
 * import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
 * import * as NodePath from "@effect/platform-node/NodePath"
 * import { writeFileWithinCanonicalRootAtomically } from "@beep/file-processing/PathSafety/PathSafetyService"
 * import * as Effect from "effect/Effect"
 * import * as FileSystem from "effect/FileSystem"
 * import * as Layer from "effect/Layer"
 *
 * const program = Effect.gen(function* () {
 *   const fs = yield* FileSystem.FileSystem
 *   const canonicalRoot = yield* fs.makeTempDirectoryScoped().pipe(Effect.flatMap(fs.realPath))
 *   const written = yield* writeFileWithinCanonicalRootAtomically({
 *     canonicalRoot,
 *     candidate: "artifacts/report.txt",
 *     bytes: new TextEncoder().encode("ready")
 *   })
 *   return yield* fs.readFileString(written)
 * })
 *
 * const nodeLayer = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer)
 * await Effect.runPromise(program.pipe(Effect.scoped, Effect.provide(nodeLayer))) // => "ready"
 * ```
 *
 * @category programs
 */
export const writeFileWithinCanonicalRootAtomically: (options: {
  readonly canonicalRoot: string
  readonly candidate: string
  readonly bytes: Uint8Array
}) => Effect.Effect<string, PathSafetyError | PlatformError, FileSystem.FileSystem | Path.Path> = Effect.fn(
  "PathSafety.writeFileWithinCanonicalRootAtomically"
)(function* (options): Effect.fn.Return<string, PathSafetyError | PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  return yield* writeWithinCanonicalRootAtomically({
    fs,
    path,
    canonicalRoot: options.canonicalRoot,
    candidate: options.candidate,
    bytes: options.bytes
  })
})

/**
 * Write bytes atomically to a root-contained destination.
 *
 * **Details**
 *
 * The destination is containment-checked before and after parent-directory creation. The bytes are then written with
 * exclusive creation and mode `0o600` inside an unpredictable temporary directory beside the destination, before an
 * atomic rename promotes them into place. Temporary artifacts are removed on success, failure, or interruption.
 * Cleanup remains fail-closed before promotion. After the rename commits the target, cleanup is best-effort so a
 * leftover empty temporary directory cannot make callers treat the committed write as failed and retry it.
 *
 * **Gotchas**
 *
 * This prevents writes through a pre-positioned predictable temporary-file symlink. Callers that allow another
 * principal to rename entries in the destination directory still need an operating-system boundary with
 * directory-handle-relative operations for complete concurrent-adversary protection.
 *
 * **Example** (Write atomically under a root)
 *
 * ```ts
 * import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
 * import * as NodePath from "@effect/platform-node/NodePath"
 * import { writeFileWithinRootAtomically } from "@beep/file-processing/PathSafety/PathSafetyService"
 * import * as Effect from "effect/Effect"
 * import * as FileSystem from "effect/FileSystem"
 * import * as Layer from "effect/Layer"
 *
 * const program = Effect.gen(function* () {
 *   const fs = yield* FileSystem.FileSystem
 *   const root = yield* fs.makeTempDirectoryScoped()
 *   const written = yield* writeFileWithinRootAtomically({
 *     root,
 *     candidate: "artifacts/report.txt",
 *     bytes: new TextEncoder().encode("ready")
 *   })
 *   return yield* fs.readFileString(written)
 * })
 *
 * const nodeLayer = Layer.mergeAll(NodeFileSystem.layer, NodePath.layer)
 * await Effect.runPromise(program.pipe(Effect.scoped, Effect.provide(nodeLayer))) // => "ready"
 * ```
 *
 * @category programs
 */
export const writeFileWithinRootAtomically: (options: {
  readonly root: string
  readonly candidate: string
  readonly bytes: Uint8Array
}) => Effect.Effect<string, PathSafetyError | PlatformError, FileSystem.FileSystem | Path.Path> = Effect.fn(
  "PathSafety.writeFileWithinRootAtomically"
)(function* (options): Effect.fn.Return<string, PathSafetyError | PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const canonicalRoot = yield* canonicalizeRoot({ fs, root: options.root, candidate: options.candidate })
  return yield* writeWithinCanonicalRootAtomically({
    fs,
    path,
    canonicalRoot,
    candidate: options.candidate,
    bytes: options.bytes
  })
})

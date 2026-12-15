/**
 * Virtual trees for the walker's tests: a `FileSystem` and `Path` over an in-memory volume, misbehaving in the
 * realistic ways a test names.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"

import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * A virtual tree: absolute path to file contents. Directories are implied by their files.
 *
 * @category models
 */
export type Tree = Readonly<Record<string, string>>

/**
 * The reasons an injected fault fails with.
 *
 * @category models
 */
export const FaultReason = LiteralKit(["NotFound", "PermissionDenied"])

export type FaultReason = typeof FaultReason.Type

/**
 * Knobs for making a fixture tree misbehave in specific, realistic ways.
 *
 * **Details**
 *
 * `symlinks` maps a link path to its absolute target: the link appears in its parent's listing, `stat` resolves
 * through it (a missing target is a dangling link and stats `NotFound`), and `readLink` succeeds on it. `unreadable`
 * directories fail `readDirectory` with `PermissionDenied`. `unresolvable` paths fail `realPath` with the given
 * reason, so the cycle guard's resolve is exercised apart from an unreadable listing. `vanished` directories list and
 * stat as directories but fail `readDirectory` with `NotFound`: the benign race.
 *
 * @category models
 */
export interface FileSystemOptions {
  readonly symlinks?: Readonly<Record<string, string>>
  readonly unreadable?: HashSet.HashSet<string>
  readonly unresolvable?: Readonly<Record<string, FaultReason>>
  readonly vanished?: HashSet.HashSet<string>
}

/** Every knob, the ones a test left out empty. */
const knobsOf = (options: FileSystemOptions): Required<FileSystemOptions> => ({
  symlinks: {},
  unreadable: HashSet.empty<string>(),
  unresolvable: {},
  vanished: HashSet.empty<string>(),
  ...options
})

/** A fault that fails one call with the reason Node's adapter would give. */
const injected =
  (method: "readDirectory" | "realPath") =>
  (reason: FaultReason) =>
  (path: string): Effect.Effect<never, PlatformError.PlatformError> =>
    Effect.fail(MemoryFileSystem.failure(reason, { method, path }))

/** The in-memory file system over a tree, with the faults the options name. */
const fileSystem =
  (tree: Tree) =>
  (options: FileSystemOptions): Layer.Layer<FileSystem.FileSystem> => {
    const { symlinks, unreadable, unresolvable, vanished } = knobsOf(options)
    const seed: MemoryFileSystem.Seed = {
      ...unreadable.pipe(
        HashSet.union(vanished),
        R.fromIterableWith((dir) => [dir, MemoryFileSystem.directory()])
      ),
      ...tree,
      ...R.map(symlinks, (target) => MemoryFileSystem.symlink(target))
    }
    return MemoryFileSystem.layerWith(seed, {
      faults: {
        readDirectory: (path) =>
          HashSet.has(unreadable, path)
            ? injected("readDirectory")("PermissionDenied")(path)
            : HashSet.has(vanished, path)
              ? injected("readDirectory")("NotFound")(path)
              : undefined,
        realPath: (path) =>
          O.match(R.get(unresolvable, path), {
            onNone: () => undefined,
            onSome: (reason) => injected("realPath")(reason)(path)
          })
      }
    })
  }

/**
 * A `FileSystem` and `Path` layer over a virtual tree that misbehaves as `options` describes.
 *
 * @category layers
 */
export const platformWith: {
  /**
   * Data-last: the options first, the tree after.
   */
  (options: FileSystemOptions): (tree: Tree) => Layer.Layer<FileSystem.FileSystem | Path.Path>
  /**
   * Data-first: the tree, then the options.
   */
  (tree: Tree, options: FileSystemOptions): Layer.Layer<FileSystem.FileSystem | Path.Path>
} = dual(2, (tree: Tree, options: FileSystemOptions): Layer.Layer<FileSystem.FileSystem | Path.Path> =>
  Layer.mergeAll(fileSystem(tree)(options), Path.layer)
)

/**
 * A `FileSystem` and `Path` layer over a well-behaved virtual tree: the platform half of every suite.
 *
 * @category layers
 */
export const platform = (tree: Tree): Layer.Layer<FileSystem.FileSystem | Path.Path> => platformWith(tree, {})

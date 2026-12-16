/**
 * An in-memory `FileSystem` for tests: a volume seeded with files, folders and symbolic links, faults laid over any
 * method, and a view of what the volume holds after the program ran.
 *
 * **Details**
 *
 * Paths are absolute POSIX paths. `stat`, `access`, `exists`, `readFile` and `realPath` follow links, a dangling link
 * failing `NotFound`; `readLink` and `lstat` read the link itself. Every failure is the `PlatformError` Node's adapter
 * gives for the same call on a real disk.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import { fail } from "./internal/failure.ts"
import { faultDerived, faultPrimitives } from "./internal/faults.ts"
import { $I } from "./internal/identity.ts"
import { primitives } from "./internal/primitives.ts"
import type { Store } from "./internal/store.ts"
import { Node, childOf, makeStore, nextIno, normalPath, pathsOf, segmentsOf } from "./internal/store.ts"

export type SeedNode = Data.TaggedEnum<{
  readonly Directory: {}
  readonly Symlink: { readonly target: string }
}>

/**
 * A seeded node that is not a file, an empty folder or a symbolic link with its target: the constructors and matchers
 * of a {@link SeedNode}.
 *
 * @category constructors
 */
export const SeedNode = Data.taggedEnum<SeedNode>()

/**
 * What a seed puts at one path: a file's text, a file's bytes, or a folder or link made with {@link directory} or
 * {@link symlink}.
 *
 * @category models
 */
export type SeedEntry = string | Uint8Array | SeedNode

/**
 * A volume's starting contents by absolute path; the folders that hold each entry are made with it.
 *
 * @category models
 */
export type Seed = R.ReadonlyRecord<string, SeedEntry>

/**
 * An empty folder, for a seed.
 *
 * **Example** (Seed an empty folder)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { directory, makeSync } from "@beep/memory-file-system/MemoryFileSystem"
 *
 * const handle = makeSync({ "/empty": directory() })
 * Effect.runSync(handle.fileSystem.readDirectory("/empty")) // => []
 * ```
 *
 * @category constructors
 */
export const directory = (): SeedEntry => SeedNode.Directory()

/**
 * A symbolic link to `target`, for a seed; the target may be relative to the link's folder, and may not exist.
 *
 * **Example** (Seed a link to a file)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { makeSync, symlink } from "@beep/memory-file-system/MemoryFileSystem"
 *
 * const handle = makeSync({ "/real.txt": "hello", "/link.txt": symlink("/real.txt") })
 * Effect.runSync(handle.fileSystem.readFileString("/link.txt")) // => "hello"
 * Effect.runSync(handle.fileSystem.readLink("/link.txt")) // => "/real.txt"
 * ```
 *
 * @category constructors
 */
export const symlink = (target: string): SeedEntry => SeedNode.Symlink({ target })

/**
 * Every method of a `FileSystem` a fault may be laid over.
 *
 * @category models
 */
export type FaultMethod = {
  readonly [M in keyof FileSystem.FileSystem]: FileSystem.FileSystem[M] extends (...args: never) => unknown ? M : never
}[keyof FileSystem.FileSystem]

/**
 * A fault on one method: it takes the call's own arguments and answers in the method's place, or returns `undefined`
 * to let the call through.
 *
 * @category models
 */
export type FaultHandler<M extends FaultMethod> = (
  ...args: Parameters<FileSystem.FileSystem[M]>
) => ReturnType<FileSystem.FileSystem[M]> | undefined

/**
 * The faults laid over a volume, at most one a method.
 *
 * @category models
 */
export type Faults = { readonly [M in FaultMethod]?: FaultHandler<M> }

/**
 * Faults built from the file system they are laid over, so a handler can call the method it stands in for without
 * meeting its own fault.
 *
 * @category models
 */
export type FaultsFactory = (base: FileSystem.FileSystem) => Faults

/**
 * How a volume is built: the faults laid over it, if any.
 *
 * @category models
 */
export interface Options {
  readonly faults?: Faults | FaultsFactory
}

/**
 * What a volume holds, read after the program ran: no link is followed and nothing fails.
 *
 * @category services
 */
export interface VolumeShape {
  readonly text: (path: string) => O.Option<string>
  readonly paths: () => ReadonlyArray<string>
  readonly has: (path: string) => boolean
}

/**
 * The view of the volume a layer of this module provides beside its `FileSystem`.
 *
 * **Example** (Read what a program wrote)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as FileSystem from "effect/FileSystem"
 * import * as O from "effect/Option"
 * import { Volume, layer } from "@beep/memory-file-system/MemoryFileSystem"
 *
 * const program = Effect.gen(function* () {
 *   const fs = yield* FileSystem.FileSystem
 *   yield* fs.writeFileString("/note.txt", "kept")
 *   const volume = yield* Volume
 *   return O.getOrNull(volume.text("/note.txt"))
 * })
 * program.pipe(Effect.provide(layer), Effect.runSync) // => "kept"
 * ```
 *
 * @category services
 */
export class Volume extends Context.Service<Volume, VolumeShape>()($I.id("Volume")) {}

/**
 * One built volume: its file system, its view, and a layer that provides both, the same volume each time it is built.
 *
 * @category models
 */
export interface Handle {
  readonly fileSystem: FileSystem.FileSystem
  readonly volume: VolumeShape
  readonly layer: Layer.Layer<FileSystem.FileSystem | Volume>
}

/** A seed and the options a volume is built from. */
interface Recipe {
  readonly seed: O.Option<Seed>
  readonly options: O.Option<Options>
}

/** The node a seed entry puts down. */
const nodeOf =
  (store: Store) =>
  (entry: SeedEntry): Node =>
    P.isString(entry)
      ? Node.File({ ino: nextIno(store), bytes: new TextEncoder().encode(entry) })
      : P.isUint8Array(entry)
        ? Node.File({ ino: nextIno(store), bytes: Uint8Array.from(entry) })
        : SeedNode.$match(entry, {
            Directory: () => Node.Directory({ ino: nextIno(store) }),
            Symlink: ({ target }) => Node.Link({ ino: nextIno(store), target })
          })

/** The folders that hold a path, made where they are missing, outermost first. */
const holdersOf =
  (store: Store) =>
  (path: string): void => {
    A.reduce(A.dropRight(segmentsOf(path), 1), "/", (folder, segment) => {
      const next = childOf(folder)(segment)
      if (!MutableHashMap.has(store.nodes, next))
        MutableHashMap.set(store.nodes, next, Node.Directory({ ino: nextIno(store) }))
      return next
    })
  }

/** A seed put on a volume: each entry at its path, its folders made first. */
const plant =
  (store: Store) =>
  (seed: Seed): void => {
    for (const [path, entry] of R.toEntries(seed)) {
      holdersOf(store)(path)
      MutableHashMap.set(store.nodes, normalPath(path), nodeOf(store)(entry))
    }
  }

/** The view of one volume. */
const viewOf = (store: Store): VolumeShape => {
  const fileAt = (path: string): O.Option<Uint8Array> =>
    store.nodes.pipe(
      MutableHashMap.get(normalPath(path)),
      O.flatMap((node) =>
        Node.$match(node, { File: ({ bytes }) => O.some(bytes), Directory: () => O.none(), Link: () => O.none() })
      )
    )
  const text: VolumeShape["text"] = (path) => O.map(fileAt(path), (bytes) => new TextDecoder().decode(bytes))
  const paths: VolumeShape["paths"] = () =>
    pipe(
      pathsOf(store),
      A.filter((path) => O.isSome(fileAt(path))),
      A.sort(Order.String)
    )
  const has: VolumeShape["has"] = (path) => MutableHashMap.has(store.nodes, normalPath(path))
  return { text, paths, has }
}

/** The file system over a volume, with the faults the options name laid over it. */
const fileSystemOf =
  (store: Store) =>
  (options: O.Option<Options>): FileSystem.FileSystem => {
    const raw = primitives(store)
    const base = FileSystem.make(raw)
    return options.pipe(
      O.flatMap((given) => O.fromUndefinedOr(given.faults)),
      O.match({
        onNone: () => base,
        onSome: (given) => {
          const faults = P.isFunction(given) ? given(base) : given
          return faultDerived({ made: FileSystem.make(faultPrimitives({ primitives: raw, faults })), faults })
        }
      })
    )
  }

/** A volume built from a recipe. */
const build = (recipe: Recipe): Handle => {
  const store = makeStore()
  for (const seed of O.toArray(recipe.seed)) plant(store)(seed)
  const fileSystem = fileSystemOf(store)(recipe.options)
  const volume = viewOf(store)
  return {
    fileSystem,
    volume,
    layer: Layer.mergeAll(Layer.succeed(FileSystem.FileSystem)(fileSystem), Layer.succeed(Volume)(volume))
  }
}

/** True when a call's one value is options: a seed's keys are absolute paths, so one value holding `faults` is. */
const optionsOnly = (args: IArguments): boolean => args.length === 1 && P.hasProperty(args[0], "faults")

/** Whether a call of `makeSync` is data-first: any call but one whose only value is options, no value at all included. */
const seedFirst = (args: IArguments): boolean => !optionsOnly(args)

/** Whether a call of `layerWith` is data-first: one that gives a seed, which a call of no value does not. */
const seedGiven = (args: IArguments): boolean => A.isReadonlyArrayNonEmpty(A.fromIterable(args)) && !optionsOnly(args)

/**
 * A volume built now from a seed, with the faults the options name.
 *
 * **Details**
 *
 * The handle's layer provides this one volume however often it is built, so a test can read `volume` after the
 * program that used the layer has run.
 *
 * **Gotchas**
 *
 * One value given alone is read as options only when it holds `faults`; `makeSync({})` is an empty seed.
 *
 * **Example** (Read a seeded file)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { makeSync } from "@beep/memory-file-system/MemoryFileSystem"
 *
 * const handle = makeSync({ "/app/.apprc": "port = 8080" })
 * Effect.runSync(handle.fileSystem.readFileString("/app/.apprc")) // => "port = 8080"
 * handle.volume.paths() // => ["/app/.apprc"]
 * ```
 *
 * @category constructors
 */
export const makeSync: {
  /**
   * Data-first: the seed, then the options; both may be left out.
   *
   * **Example** (Seed a volume with no faults)
   *
   * ```ts
   * import { makeSync } from "@beep/memory-file-system/MemoryFileSystem"
   *
   * makeSync({ "/a.txt": "a" }, {}).volume.paths() // => ["/a.txt"]
   * ```
   */
  (seed?: Seed, options?: Options): Handle
  /**
   * Data-last: the options first, the seed after.
   *
   * **Example** (Seed a faulted volume in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   * import { makeSync } from "@beep/memory-file-system/MemoryFileSystem"
   *
   * const handle = pipe({ "/a.txt": "a" }, makeSync({ faults: { exists: () => Effect.succeed(false) } }))
   * handle.volume.paths() // => ["/a.txt"]
   * ```
   */
  (options?: Options): (seed?: Seed) => Handle
} = dual(seedFirst, (seed?: Seed, options?: Options): Handle =>
  build({ seed: O.fromUndefinedOr(seed), options: O.fromUndefinedOr(options) })
)

/**
 * A layer of a new volume seeded from `seed`, with the faults the options name; each build of it is a fresh volume.
 *
 * @category layers
 */
export const layerWith: {
  /**
   * Data-first: the seed, then the options, which may be left out.
   *
   * **Example** (Fail one folder's listing)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as FileSystem from "effect/FileSystem"
   * import { failure, layerWith } from "@beep/memory-file-system/MemoryFileSystem"
   *
   * const locked = layerWith(
   *   { "/locked/a.txt": "" },
   *   {
   *     faults: {
   *       readDirectory: (path) =>
   *         path === "/locked" ? Effect.fail(failure("PermissionDenied", { method: "readDirectory", path })) : undefined
   *     }
   *   }
   * )
   * const program = Effect.gen(function* () {
   *   const fs = yield* FileSystem.FileSystem
   *   return yield* fs.readDirectory("/locked")
   * })
   * program.pipe(Effect.flip, Effect.provide(locked), Effect.runSync).message
   * // => "PermissionDenied: FileSystem.readDirectory (/locked)"
   * ```
   */
  (seed: Seed, options?: Options): Layer.Layer<FileSystem.FileSystem | Volume>
  /**
   * Data-last: the options first, the seed after.
   *
   * **Example** (Seed a layer in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as FileSystem from "effect/FileSystem"
   * import { pipe } from "effect/Function"
   * import { layerWith } from "@beep/memory-file-system/MemoryFileSystem"
   *
   * const seeded = pipe({ "/a.txt": "a" }, layerWith({ faults: {} }))
   * const program = Effect.gen(function* () {
   *   const fs = yield* FileSystem.FileSystem
   *   return yield* fs.readFileString("/a.txt")
   * })
   * program.pipe(Effect.provide(seeded), Effect.runSync) // => "a"
   * ```
   */
  (options?: Options): (seed: Seed) => Layer.Layer<FileSystem.FileSystem | Volume>
} = dual(seedGiven, (seed: Seed, options?: Options): Layer.Layer<FileSystem.FileSystem | Volume> =>
  Layer.unwrap(Effect.sync(() => build({ seed: O.some(seed), options: O.fromUndefinedOr(options) }).layer))
)

/**
 * A layer of a new, empty volume; each build of it is a fresh volume.
 *
 * @category layers
 */
export const layer: Layer.Layer<FileSystem.FileSystem | Volume> = Layer.unwrap(
  Effect.sync(() => build({ seed: O.none(), options: O.none() }).layer)
)

/**
 * The call a failure is about: the method that failed, the path it was given, and, where a test needs them, the
 * system's own words and the system call.
 *
 * @category models
 */
export interface FailureRequest {
  readonly method: string
  readonly path: string
  readonly description?: string | undefined
  readonly syscall?: string | undefined
}

/**
 * A fault that dies with `defect`, for a method a test must never reach.
 *
 * @category constructors
 */
export const die =
  (defect: unknown): (() => Effect.Effect<never>) =>
  () =>
    Effect.die(defect)

/**
 * The `PlatformError` a file-system call fails with for one reason, as Node's adapter reports it: the reason, the
 * method and the path.
 *
 * **When to use**
 *
 * To answer a call from a fault with a failure the code under test meets on a real disk.
 *
 * @category constructors
 */
export const failure: {
  /**
   * Data-last: the call first, the reason after.
   *
   * **Example** (A missing file in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { failure } from "@beep/memory-file-system/MemoryFileSystem"
   *
   * pipe("NotFound", failure({ method: "readFile", path: "/gone.txt" })).message
   * // => "NotFound: FileSystem.readFile (/gone.txt)"
   * ```
   */
  (request: FailureRequest): (reason: PlatformError.SystemErrorTag) => PlatformError.PlatformError
  /**
   * Data-first: the reason and the call.
   *
   * **Example** (A refused listing)
   *
   * ```ts
   * import { failure } from "@beep/memory-file-system/MemoryFileSystem"
   *
   * failure("PermissionDenied", { method: "readDirectory", path: "/locked" }).message
   * // => "PermissionDenied: FileSystem.readDirectory (/locked)"
   * ```
   */
  (reason: PlatformError.SystemErrorTag, request: FailureRequest): PlatformError.PlatformError
} = fail

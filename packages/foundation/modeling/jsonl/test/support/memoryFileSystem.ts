/**
 * An in-memory file system for this package's tests: files and folders by absolute path, inodes that a rename
 * keeps, handles that read, write and append, and watches that report the path itself, its direct children and
 * its ancestors.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Queue from "effect/Queue"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

/**
 * The three events a watch reports, each built by its case's constructor.
 *
 * @see {@link WatchEventCase.Encoded} for the `Create.Encoded | Update.Encoded | Remove.Encoded` input
 */
export const WatchEventCase = S.TaggedUnion({
  Create: { path: S.String },
  Update: { path: S.String },
  Remove: { path: S.String }
})

/** One event a watch reports. */
export type WatchEventCase = typeof WatchEventCase.Type
export declare namespace WatchEventCase {
  export type Create = Extract<WatchEventCase, { readonly _tag: "Create" }>
  export namespace Create {
    export interface Encoded {
      readonly _tag: "Create"
      readonly path: string
    }
  }
  export type Update = Extract<WatchEventCase, { readonly _tag: "Update" }>
  export namespace Update {
    export interface Encoded {
      readonly _tag: "Update"
      readonly path: string
    }
  }
  export type Remove = Extract<WatchEventCase, { readonly _tag: "Remove" }>
  export namespace Remove {
    export interface Encoded {
      readonly _tag: "Remove"
      readonly path: string
    }
  }
  /**
   * The input representation of `WatchEventCase`.
   *
   * @see {@link WatchEventCase} for the schema that checks the `Create.Encoded | Update.Encoded | Remove.Encoded` input
   * @category models
   */
  export type Encoded = Create.Encoded | Update.Encoded | Remove.Encoded
}

/** One file or folder: its inode number and, for a file, its bytes. */
interface MemoryNode {
  readonly ino: bigint
  readonly directory: boolean
  readonly bytes: MutableRef.MutableRef<Uint8Array>
}

/** One watch: the path it was opened on, whether that path was a folder then, and the queue its events go to. */
interface MemoryWatch {
  readonly path: string
  readonly directory: boolean
  readonly queue: Queue.Queue<FileSystem.WatchEvent>
}

/** What `subscribe` reads: the watched path and the watch's options. */
interface WatchRequest {
  readonly path: string
  readonly options: O.Option<FileSystem.WatchOptions>
}

/** A handle on a node: appending writes go to the end whatever the position. */
interface HandleRequest {
  readonly node: MemoryNode
  readonly append: boolean
}

/** A read into a buffer, at the handle's position or the one given. */
interface ReadRequest {
  readonly buffer: Uint8Array
  readonly options: O.Option<FileSystem.File.ReadOptions>
}

/** Where a write lands: the node, the position and the bytes. */
interface WriteRequest {
  readonly node: MemoryNode
  readonly position: number
  readonly data: Uint8Array
}

/** Every failure of a path that is not there, with the method that met it, as Effect's own no-op file system fails. */
const absent = FileSystem.makeNoop({})

/** The folder that holds a path: `/a/b` is in `/a`, and `/a` in `/`. */
const parentOf = (path: string): string =>
  pipe(
    Str.lastIndexOf("/")(path),
    O.match({
      onNone: () => "/",
      onSome: (index) => (index === 0 ? "/" : Str.slice(0, index)(path))
    })
  )

/** Whether `ancestor` holds `path` at any depth. */
const holds = (ancestor: string): ((path: string) => boolean) => {
  const prefix = ancestor === "/" ? "/" : `${ancestor}/`
  return (path) => path !== ancestor && Str.startsWith(prefix)(path)
}

/** The bytes of `request.data` written over `request.node` at `request.position`, the file grown to fit. */
const writeAt = (request: WriteRequest): number => {
  const current = MutableRef.get(request.node.bytes)
  const end = request.position + request.data.length
  const next = new Uint8Array(Math.max(current.length, end))
  next.set(current, 0)
  next.set(request.data, request.position)
  MutableRef.set(request.node.bytes, next)
  return request.data.length
}

/** The file's size and kind as `stat` gives them. */
const infoOf = (node: MemoryNode): FileSystem.File.Info => ({
  type: node.directory ? "Directory" : "File",
  mtime: O.none(),
  atime: O.none(),
  birthtime: O.none(),
  dev: BigInt(1),
  ino: O.some(node.ino),
  mode: node.directory ? 0o755 : 0o644,
  nlink: O.some(BigInt(1)),
  uid: O.none(),
  gid: O.none(),
  rdev: O.none(),
  size: ByteSize.bytes(MutableRef.get(node.bytes).length),
  blksize: O.none(),
  blocks: O.none()
})

/**
 * A new, empty in-memory file system holding only the root folder.
 *
 * @category constructors
 */
export const make: Effect.Effect<FileSystem.FileSystem> = Effect.sync(() => {
  const entries = MutableHashMap.empty<string, MemoryNode>()
  const watches = MutableHashMap.empty<number, MemoryWatch>()
  const counter = MutableRef.make(1)
  const next = (): number => {
    const value = MutableRef.get(counter)
    MutableRef.set(counter, value + 1)
    return value
  }
  const makeNode = (directory: boolean): MemoryNode => ({
    ino: BigInt(next()),
    directory,
    bytes: MutableRef.make(new Uint8Array(0))
  })
  MutableHashMap.set(entries, "/", makeNode(true))

  const lookup = (path: string): O.Option<MemoryNode> => MutableHashMap.get(entries, path)
  const folderExists = (path: string): boolean => O.exists(lookup(path), (node) => node.directory)

  const reaches =
    (watch: MemoryWatch): ((path: string) => boolean) =>
    (path) =>
      path === watch.path || (watch.directory && parentOf(path) === watch.path) || holds(path)(watch.path)

  const publish = (events: ReadonlyArray<FileSystem.WatchEvent>): void => {
    for (const watch of MutableHashMap.values(watches)) {
      for (const event of events) {
        if (reaches(watch)(event.path)) Queue.offerUnsafe(watch.queue, event)
      }
    }
  }
  const pathsOf = (node: MemoryNode): ReadonlyArray<string> =>
    pipe(
      A.fromIterable(entries),
      A.filter(([, entry]) => entry === node),
      A.map(([path]) => path)
    )
  const updated = (node: MemoryNode): void =>
    publish(A.map(pathsOf(node), (path) => WatchEventCase.cases.Update.make({ path })))
  const created = (path: string): void => publish([WatchEventCase.cases.Create.make({ path })])

  const under = (path: string): ReadonlyArray<string> =>
    entries.pipe(
      MutableHashMap.keys,
      A.fromIterable,
      A.filter((key) => key === path || holds(path)(key))
    )

  const create = (path: string): O.Option<MemoryNode> => {
    if (!folderExists(parentOf(path))) return O.none()
    const node = makeNode(false)
    MutableHashMap.set(entries, path, node)
    created(path)
    return O.some(node)
  }

  const handle = ({ append, node }: HandleRequest): FileSystem.File => {
    const position = MutableRef.make(0)
    const write = (data: Uint8Array): Effect.Effect<number> =>
      Effect.sync(() => {
        const at = append ? MutableRef.get(node.bytes).length : MutableRef.get(position)
        const written = writeAt({ node, position: at, data })
        MutableRef.set(position, at + written)
        if (written > 0) updated(node)
        return written
      })
    const readInto = ({ buffer, options }: ReadRequest): number => {
      const bytes = MutableRef.get(node.bytes)
      const from = pipe(
        options,
        O.flatMap((read) => O.fromUndefinedOr(read.position)),
        O.match({ onNone: () => MutableRef.get(position), onSome: (at) => Number(at) })
      )
      const count = Num.clamp(bytes.length - from, { minimum: 0, maximum: buffer.length })
      buffer.set(bytes.subarray(from, from + count), 0)
      MutableRef.set(position, from + count)
      return count
    }
    return {
      [FileSystem.FileTypeId]: FileSystem.FileTypeId,
      stat: Effect.sync(() => infoOf(node)),
      seek: (offset, from) =>
        Effect.sync(() => {
          const base = from === "start" ? 0 : MutableRef.get(position)
          MutableRef.set(position, base + Number(offset))
          return BigInt(MutableRef.get(position))
        }),
      sync: Effect.void,
      read: (buffer, options) => Effect.sync(() => readInto({ buffer, options: O.fromUndefinedOr(options) })),
      readAlloc: (size, options) =>
        Effect.sync(() => {
          const buffer = new Uint8Array(size)
          const count = readInto({ buffer, options: O.fromUndefinedOr(options) })
          return count === 0 && size > 0 ? O.none() : O.some(buffer.subarray(0, count))
        }),
      truncate: (length) =>
        Effect.sync(() => {
          const bytes = MutableRef.get(node.bytes)
          MutableRef.set(
            node.bytes,
            O.match(O.fromUndefinedOr(length), {
              onNone: () => new Uint8Array(0),
              onSome: (size) => {
                const kept = new Uint8Array(size)
                kept.set(bytes.subarray(0, Math.min(size, bytes.length)), 0)
                return kept
              }
            })
          )
          updated(node)
        }),
      write,
      writeAll: (buffer) => Effect.asVoid(write(buffer))
    }
  }

  const open: FileSystem.FileSystem["open"] = (path, options) =>
    Effect.suspend(() => {
      const flag = pipe(
        O.fromUndefinedOr(options),
        O.flatMap((opened) => O.fromUndefinedOr(opened.flag))
      )
      const reading = O.match(flag, { onNone: () => true, onSome: Str.startsWith("r") })
      const append = O.exists(flag, Str.startsWith("a"))
      return O.match(lookup(path), {
        onNone: () =>
          reading
            ? absent.open(path)
            : O.match(create(path), {
                onNone: () => absent.open(path),
                onSome: (node) => Effect.succeed(handle({ node, append }))
              }),
        onSome: (node) =>
          Effect.sync(() => {
            if (O.exists(flag, Str.startsWith("w"))) {
              MutableRef.set(node.bytes, new Uint8Array(0))
              updated(node)
            }
            return handle({ node, append })
          })
      })
    })

  const writeFile: FileSystem.FileSystem["writeFile"] = (path, data, options) =>
    Effect.suspend(() => {
      const append = pipe(
        O.fromUndefinedOr(options),
        O.flatMap((write) => O.fromUndefinedOr(write.flag)),
        O.exists(Str.startsWith("a"))
      )
      return O.match(lookup(path), {
        onNone: () =>
          O.match(create(path), {
            onNone: () => absent.writeFile(path, data),
            onSome: (node) =>
              Effect.sync(() => {
                writeAt({ node, position: 0, data })
                if (data.byteLength > 0) updated(node)
              })
          }),
        onSome: (node) =>
          Effect.sync(() => {
            if (!append) MutableRef.set(node.bytes, new Uint8Array(0))
            writeAt({ node, position: MutableRef.get(node.bytes).length, data })
            updated(node)
          })
      })
    })

  const makeDirectory: FileSystem.FileSystem["makeDirectory"] = (path, options) =>
    Effect.suspend(() => {
      if (MutableHashMap.has(entries, path)) return Effect.void
      const parent = parentOf(path)
      const recursive = O.exists(O.fromUndefinedOr(options), (make) => make.recursive === true)
      const ready = folderExists(parent)
        ? Effect.void
        : recursive
          ? makeDirectory(parent, options)
          : absent.access(parent)
      return Effect.andThen(
        ready,
        Effect.sync(() => {
          MutableHashMap.set(entries, path, makeNode(true))
          created(path)
        })
      )
    })

  const remove: FileSystem.FileSystem["remove"] = (path, options) =>
    Effect.suspend(() =>
      O.match(lookup(path), {
        onNone: () =>
          O.exists(O.fromUndefinedOr(options), (removal) => removal.force === true) ? Effect.void : absent.access(path),
        onSome: () =>
          Effect.sync(() => {
            const gone = under(path)
            for (const key of gone) MutableHashMap.remove(entries, key)
            publish(A.map(gone, (removed) => WatchEventCase.cases.Remove.make({ path: removed })))
          })
      })
    )

  const rename: FileSystem.FileSystem["rename"] = (from, to) =>
    Effect.suspend(() =>
      O.match(lookup(from), {
        onNone: () => absent.rename(from, to),
        onSome: () =>
          folderExists(parentOf(to))
            ? Effect.sync(() => {
                const moved = A.map(under(from), (key) => [key, Str.slice(from.length)(key)] as const)
                const nodes = A.getSomes(
                  A.map(moved, ([key, rest]) => O.map(lookup(key), (node) => [`${to}${rest}`, node] as const))
                )
                for (const key of under(to)) MutableHashMap.remove(entries, key)
                for (const [key] of moved) MutableHashMap.remove(entries, key)
                for (const [key, node] of nodes) MutableHashMap.set(entries, key, node)
                publish([
                  WatchEventCase.cases.Remove.make({ path: from }),
                  WatchEventCase.cases.Create.make({ path: to })
                ])
              })
            : absent.rename(from, to)
      })
    )

  const access: FileSystem.FileSystem["access"] = (path) =>
    Effect.suspend(() => (MutableHashMap.has(entries, path) ? Effect.void : absent.access(path)))

  const subscribe = Effect.fnUntraced(function* (
    request: WatchRequest
  ): Effect.fn.Return<Stream.Stream<FileSystem.WatchEvent>, PlatformError.PlatformError, Scope.Scope> {
    yield* access(request.path)
    const queue = yield* Queue.unbounded<FileSystem.WatchEvent>()
    const id = next()
    MutableHashMap.set(watches, id, {
      path: request.path,
      directory: folderExists(request.path),
      queue
    })
    yield* Effect.addFinalizer(() => Effect.sync(() => MutableHashMap.remove(watches, id)))
    pipe(
      request.options,
      O.flatMap((options) => O.fromUndefinedOr(options.onReady)),
      O.match({ onNone: () => undefined, onSome: (ready) => ready() })
    )
    return Stream.fromQueue(queue)
  })

  const temporary = Effect.sync(() => {
    const path = `/tmp/memory-${next()}`
    if (!folderExists("/tmp")) MutableHashMap.set(entries, "/tmp", makeNode(true))
    MutableHashMap.set(entries, path, makeNode(true))
    created(path)
    return path
  })

  return FileSystem.make({
    ...absent,
    access,
    makeDirectory,
    makeTempDirectory: () => temporary,
    makeTempDirectoryScoped: () =>
      Effect.acquireRelease(temporary, (path) => Effect.ignore(remove(path, { recursive: true, force: true }))),
    open,
    readDirectory: (path) =>
      Effect.suspend(() =>
        folderExists(path)
          ? Effect.sync(() =>
              entries.pipe(
                MutableHashMap.keys,
                A.fromIterable,
                A.filter((key) => key !== path && parentOf(key) === path),
                A.map(Str.slice(path === "/" ? 1 : path.length + 1))
              )
            )
          : absent.readDirectory(path)
      ),
    readFile: (path) =>
      Effect.suspend(() =>
        O.match(lookup(path), {
          onNone: () => absent.readFile(path),
          onSome: (node) => Effect.sync(() => Uint8Array.from(MutableRef.get(node.bytes)))
        })
      ),
    realPath: (path) =>
      Effect.suspend(() => (MutableHashMap.has(entries, path) ? Effect.succeed(path) : absent.realPath(path))),
    remove,
    rename,
    stat: (path) =>
      Effect.suspend(() =>
        O.match(lookup(path), { onNone: () => absent.stat(path), onSome: (node) => Effect.succeed(infoOf(node)) })
      ),
    truncate: (path, length) =>
      Effect.suspend(() =>
        O.match(lookup(path), {
          onNone: () => absent.truncate(path, length),
          onSome: (node) => handle({ node, append: false }).truncate(length)
        })
      ),
    watch: (path, options) => Stream.unwrap(subscribe({ path, options: O.fromUndefinedOr(options) })),
    writeFile
  })
})

/**
 * The in-memory file system as the `FileSystem` service.
 *
 * @category layers
 */
export const layer: Layer.Layer<FileSystem.FileSystem> = Layer.effect(FileSystem.FileSystem, make)

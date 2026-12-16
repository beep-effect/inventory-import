/**
 * The primitive methods of an in-memory `FileSystem` over one volume: the ones `FileSystem.make` derives the rest
 * from.
 *
 * **Details**
 *
 * Every method resolves its path through the volume's links as a POSIX kernel does and fails with the reason Node's
 * adapter gives on a real disk: `NotFound` for a path that is not there, `AlreadyExists` for one that is,
 * `BadResource` for a file where a folder is needed or the other way round. `open` gives a handle over one file, so
 * `stream` and `sink` work; each of its reads sees the file as it is then. A method the tests of the packages that use
 * this volume never call (`watch`, `link`, `chown`, `truncate`, the temporary files) fails `NotFound`, as Effect's
 * no-op file system does.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import * as Utf8 from "@beep/text/Utf8"

import { fail } from "./failure.ts"
import type { Lookup, Resolved, Store } from "./store.ts"
import { Node, childOf, nextIno, normalPath, parentOf, pathsOf, resolve } from "./store.ts"

/**
 * The methods `FileSystem.make` takes; it derives `exists`, `readFileString`, `writeFileString`, `stream`, `sink` and
 * `glob` from them.
 *
 * @category models
 */
export type Primitives = Parameters<typeof FileSystem.make>[0]

/** A path looked up for one method, whose name a failure carries. */
interface Call extends Lookup {
  readonly method: string
}

/** A path that names a node, with the node. */
interface Located {
  readonly path: string
  readonly node: Node
}

/** A folder to list, and whether everything under it is listed or only what it holds. */
interface Listing {
  readonly store: Store
  readonly folder: string
  readonly recursive: boolean
}

/** A node put at a real path. */
interface Placement {
  readonly store: Store
  readonly path: string
  readonly node: Node
}

/** Every method this volume does not keep fails `NotFound`, with the method's name, as Effect's no-op does. */
const absent = FileSystem.makeNoop({})

/** What no in-memory node has: owners, devices, block sizes and times. */
const unknownStat = {
  mtime: O.none<Date>(),
  atime: O.none<Date>(),
  birthtime: O.none<Date>(),
  dev: BigInt(1),
  nlink: O.some(BigInt(1)),
  uid: O.none<number>(),
  gid: O.none<number>(),
  rdev: O.none<bigint>(),
  blksize: O.none<ByteSize.ByteSize>(),
  blocks: O.none<bigint>()
}

/** The `File.Type` of a node, as `stat` and a directory entry give it. */
const typeOf = (node: Node): FileSystem.File.Type =>
  Node.$match(node, {
    File: (): FileSystem.File.Type => "File",
    Directory: (): FileSystem.File.Type => "Directory",
    Link: (): FileSystem.File.Type => "SymbolicLink"
  })

/** The size of a node: a file's bytes, a link's target in UTF-8, nothing for a folder. */
const sizeOf = (node: Node): ByteSize.ByteSize =>
  Node.$match(node, {
    File: ({ bytes }) => ByteSize.bytes(bytes.length),
    Directory: () => ByteSize.zero,
    Link: ({ target }) => Utf8.size(target)
  })

/** What `stat` reports of a node. */
const infoOf = (node: Node): FileSystem.File.Info => ({
  ...unknownStat,
  type: typeOf(node),
  ino: O.some(node.ino),
  mode: Node.$is("Directory")(node) ? 0o755 : 0o644,
  size: sizeOf(node)
})

/**
 * The path a call names, resolved when the call runs, or the failure the call meets on the way.
 *
 * **Gotchas**
 *
 * The volume is read when the effect runs, never when it is built, so a call made before a write sees the write.
 */
const located = (call: Call): Effect.Effect<Resolved, PlatformError.PlatformError> =>
  Effect.suspend(() =>
    resolve(call).pipe(
      Result.mapError((reason) => fail(reason, call)),
      Effect.fromResult
    )
  )

/** The node a call names, or `NotFound` when nothing is there. */
const found = (call: Call): Effect.Effect<Located, PlatformError.PlatformError> =>
  Effect.flatMap(located(call), (resolved) =>
    O.match(resolved.node, {
      onNone: () => Effect.fail(fail("NotFound", call)),
      onSome: (node) => Effect.succeed({ path: resolved.path, node })
    })
  )

/** Whether a real path lies under a real folder, at any depth. */
const under =
  (folder: string): ((path: string) => boolean) =>
  (path) =>
    path !== folder && Str.startsWith(folder === "/" ? "/" : `${folder}/`)(path)

/** The real paths at and under a real path, deepest last. */
const subtreeOf = (located: Placement): ReadonlyArray<string> =>
  A.filter(pathsOf(located.store), (path) => path === located.path || under(located.path)(path))

/** A node put at its real path. */
const place = (placement: Placement): void => {
  MutableHashMap.set(placement.store.nodes, placement.path, placement.node)
}

/** The bytes of several chunks, one after another. */
const joined = (chunks: ReadonlyArray<Uint8Array>): Uint8Array => {
  const bytes = new Uint8Array(A.reduce(chunks, 0, (total, chunk) => total + chunk.length))
  A.reduce(chunks, 0, (offset, chunk) => {
    bytes.set(chunk, offset)
    return offset + chunk.length
  })
  return bytes
}

/** Whether an options record asks for one flag. */
const asks =
  <K extends string>(key: K): ((options: Partial<Record<K, boolean | undefined>> | undefined) => boolean) =>
  (options) =>
    O.exists(O.fromUndefinedOr(options), (given) => given[key] === true)

const recursiveAsked = asks("recursive")
const forceAsked = asks("force")

/** The names directly in a real folder, or every path under it relative to it when `recursive` is asked. */
const listing = ({ folder, recursive, store }: Listing): Array<string> =>
  pipe(
    pathsOf(store),
    A.filter((path) => (recursive ? under(folder)(path) : path !== folder && parentOf(path) === folder)),
    A.map(Str.slice(folder === "/" ? 1 : folder.length + 1)),
    A.sort(Order.String)
  )

/** What an open flag asks of the file: whether a missing one is made, emptied, written at its end or refused when there. */
interface Opening {
  readonly create: boolean
  readonly truncate: boolean
  readonly append: boolean
  readonly exclusive: boolean
}

/** What one open flag asks: `r` reads a file that must be there, `w` empties or makes it, `a` writes at its end. */
const openingOf = (flag: FileSystem.OpenFlag): Opening => ({
  create: !Str.startsWith("r")(flag),
  truncate: Str.startsWith("w")(flag),
  append: Str.startsWith("a")(flag),
  exclusive: Str.includes("x")(flag)
})

/** A file's bytes, a chunk, and where the chunk is written. */
interface Write {
  readonly bytes: Uint8Array
  readonly chunk: Uint8Array
  readonly position: number
}

/** The bytes of a file with a chunk written at its position, the file growing with zeros where the write starts past it. */
const writtenAt = (write: Write): Uint8Array => {
  const next = new Uint8Array(Math.max(write.bytes.byteLength, write.position + write.chunk.byteLength))
  next.set(write.bytes, 0)
  next.set(write.chunk, write.position)
  return next
}

/** A file's bytes and the length it is cut or grown to. */
interface Truncation {
  readonly bytes: Uint8Array
  readonly length: number
}

/** The bytes of a file cut or grown with zeros to a length. */
const truncatedTo = (truncation: Truncation): Uint8Array => {
  const next = new Uint8Array(truncation.length)
  next.set(truncation.bytes.subarray(0, truncation.length), 0)
  return next
}

/** A file node of the volume. */
type FileNode = Extract<Node, { readonly _tag: "File" }>

/** A file handle and the volume it reads and writes: the real path it was opened at, and what its flag asked. */
interface Handle {
  readonly store: Store
  readonly path: string
  readonly opening: Opening
}

/** Where a read starts, and whether it moves the handle's cursor: a read at a given position leaves the cursor. */
interface ReadStart {
  readonly start: bigint
  readonly advance: boolean
}

/** How many bytes a read takes, and the options it was given. */
interface ReadRequest {
  readonly size: number
  readonly options: FileSystem.File.ReadOptions | undefined
}

/** A file node and the bytes it is to hold. */
interface Replacement {
  readonly file: FileNode
  readonly bytes: Uint8Array
}

/**
 * An open file over one node of the volume. Each call reads the node as it is when the call runs, so a write through
 * the handle or through the file system is seen by the next read; the cursor is the handle's own.
 */
const fileOf = (handle: Handle): FileSystem.File => {
  const cursor = MutableRef.make(BigInt(0))
  const call = (method: string): Call => ({ store: handle.store, method, path: handle.path, follow: false })
  const current = (method: string): Effect.Effect<FileNode, PlatformError.PlatformError> =>
    Effect.flatMap(found(call(method)), (target) =>
      Node.$match(target.node, {
        File: (file): Effect.Effect<FileNode, PlatformError.PlatformError> => Effect.succeed(file),
        Directory: () => Effect.fail(fail("BadResource", call(method))),
        Link: () => Effect.fail(fail("BadResource", call(method)))
      })
    )
  const replace = (replacement: Replacement): void =>
    place({
      store: handle.store,
      path: handle.path,
      node: Node.File({ ino: replacement.file.ino, bytes: replacement.bytes })
    })
  const startOf = (options: FileSystem.File.ReadOptions | undefined): ReadStart =>
    O.fromUndefinedOr(options).pipe(
      O.flatMap((given) => O.fromUndefinedOr(given.position)),
      O.match({
        onNone: () => ({ start: MutableRef.get(cursor), advance: true }),
        onSome: (position) => ({ start: position, advance: false })
      })
    )
  const readAt = (request: ReadRequest): Effect.Effect<Uint8Array, PlatformError.PlatformError> =>
    Effect.map(current("read"), (file) => {
      const { advance, start } = startOf(request.options)
      const from = Number(start)
      const chunk = Uint8Array.from(file.bytes.subarray(from, from + request.size))
      if (advance) MutableRef.set(cursor, BigInt(from + chunk.byteLength))
      return chunk
    })
  const write = (chunk: Uint8Array): Effect.Effect<number, PlatformError.PlatformError> =>
    Effect.map(current("write"), (file) => {
      const position = handle.opening.append ? file.bytes.byteLength : Number(MutableRef.get(cursor))
      replace({ file, bytes: writtenAt({ bytes: file.bytes, chunk, position }) })
      MutableRef.set(cursor, BigInt(position + chunk.byteLength))
      return chunk.byteLength
    })
  return {
    [FileSystem.FileTypeId]: FileSystem.FileTypeId,
    stat: Effect.map(current("stat"), infoOf),
    seek: (offset, from) =>
      Effect.suspend(() => {
        const target = from === "start" ? offset : MutableRef.get(cursor) + offset
        return target < BigInt(0)
          ? Effect.fail(
              PlatformError.badArgument({
                module: "FileSystem",
                method: "seek",
                description: "cannot seek before the start of the file"
              })
            )
          : Effect.sync(() => {
              MutableRef.set(cursor, target)
              return target
            })
      }),
    sync: Effect.void,
    read: (buffer, options) =>
      Effect.map(readAt({ size: buffer.byteLength, options }), (chunk) => {
        buffer.set(chunk, 0)
        return chunk.byteLength
      }),
    readAlloc: (size, options) =>
      Effect.map(readAt({ size, options }), (chunk) => (chunk.byteLength > 0 ? O.some(chunk) : O.none())),
    truncate: (length) =>
      Effect.map(current("truncate"), (file) =>
        replace({
          file,
          bytes: O.match(O.fromUndefinedOr(length), {
            onNone: () => new Uint8Array(0),
            onSome: (kept) => truncatedTo({ bytes: file.bytes, length: kept })
          })
        })
      ),
    write,
    writeAll: (chunk) => Effect.asVoid(write(chunk))
  }
}

/**
 * The primitive methods over one volume.
 *
 * @category constructors
 */
export const primitives = (store: Store): Primitives => {
  const followed =
    (method: string) =>
    (path: string): Call => ({ store, method, path, follow: true })
  const literal =
    (method: string) =>
    (path: string): Call => ({ store, method, path, follow: false })

  const folderOf = (request: Call): Effect.Effect<Located, PlatformError.PlatformError> =>
    found(request).pipe(
      Effect.filterOrFail(
        (target) => Node.$is("Directory")(target.node),
        () => fail("BadResource", request)
      )
    )

  const makeDirectory: Primitives["makeDirectory"] = (path, options) =>
    Effect.suspend(() =>
      Result.match(resolve(literal("makeDirectory")(normalPath(path))), {
        onFailure: (reason) =>
          reason === "NotFound" && recursiveAsked(options)
            ? Effect.andThen(makeDirectory(parentOf(normalPath(path)), options), makeDirectory(path, options))
            : Effect.fail(fail(reason, literal("makeDirectory")(path))),
        onSuccess: (resolved) =>
          O.match(resolved.node, {
            onNone: () =>
              Effect.sync(() => place({ store, path: resolved.path, node: Node.Directory({ ino: nextIno(store) }) })),
            onSome: (node) =>
              recursiveAsked(options) && Node.$is("Directory")(node)
                ? Effect.void
                : Effect.fail(fail("AlreadyExists", literal("makeDirectory")(path)))
          })
      })
    )

  const writeFile: Primitives["writeFile"] = (path, data, options) =>
    Effect.flatMap(located(followed("writeFile")(path)), (resolved) => {
      const appending = O.exists(O.fromUndefinedOr(options), (given) =>
        O.exists(O.fromUndefinedOr(given.flag), Str.startsWith("a"))
      )
      const before = O.match(resolved.node, {
        onNone: () => O.some(new Uint8Array(0)),
        onSome: (node) => (Node.$is("File")(node) ? O.some(appending ? node.bytes : new Uint8Array(0)) : O.none())
      })
      return O.match(before, {
        onNone: () => Effect.fail(fail("BadResource", followed("writeFile")(path))),
        onSome: (bytes) =>
          Effect.sync(() =>
            place({
              store,
              path: resolved.path,
              node: Node.File({ ino: nextIno(store), bytes: joined([bytes, data]) })
            })
          )
      })
    })

  const remove: Primitives["remove"] = (path, options) =>
    Effect.suspend(() =>
      Result.match(resolve(literal("remove")(path)), {
        onFailure: (reason) =>
          reason === "NotFound" && forceAsked(options)
            ? Effect.void
            : Effect.fail(fail(reason, literal("remove")(path))),
        onSuccess: (resolved) =>
          O.match(resolved.node, {
            onNone: () => (forceAsked(options) ? Effect.void : Effect.fail(fail("NotFound", literal("remove")(path)))),
            onSome: (node) =>
              Node.$is("Directory")(node) && !recursiveAsked(options)
                ? Effect.fail(fail("BadResource", literal("remove")(path)))
                : Effect.sync(() => {
                    for (const gone of subtreeOf({ store, path: resolved.path, node }))
                      MutableHashMap.remove(store.nodes, gone)
                  })
          })
      })
    )

  const rename: Primitives["rename"] = (oldPath, newPath) =>
    Effect.flatMap(
      Effect.all([found(literal("rename")(oldPath)), located(literal("rename")(newPath))], { concurrency: 1 }),
      ([from, to]) =>
        Effect.sync(() => {
          const moved = A.map(subtreeOf({ store, path: from.path, node: from.node }), (path) => ({
            path: `${to.path}${Str.slice(from.path.length)(path)}`,
            node: MutableHashMap.get(store.nodes, path)
          }))
          for (const gone of subtreeOf({ store, path: from.path, node: from.node }))
            MutableHashMap.remove(store.nodes, gone)
          for (const gone of subtreeOf({ store, path: to.path, node: from.node }))
            MutableHashMap.remove(store.nodes, gone)
          for (const entry of moved) O.map(entry.node, (node) => place({ store, path: entry.path, node }))
        })
    )

  const makeTempDirectory: Primitives["makeTempDirectory"] = (options) =>
    Effect.suspend(() => {
      const given = O.fromUndefinedOr(options)
      const folder = given.pipe(
        O.flatMap((made) => O.fromUndefinedOr(made.directory)),
        O.match({ onNone: () => "/tmp", onSome: normalPath })
      )
      const ino = nextIno(store)
      const name = given.pipe(
        O.flatMap((made) => O.fromUndefinedOr(made.prefix)),
        O.match({ onNone: () => `memory-${ino}`, onSome: (prefix) => `${prefix}${ino}` })
      )
      const path = childOf(folder)(name)
      return makeDirectory(folder, { recursive: true }).pipe(Effect.andThen(makeDirectory(path)), Effect.as(path))
    })

  const open: Primitives["open"] = (path, options) => {
    const opening = O.fromUndefinedOr(options).pipe(
      O.flatMap((given) => O.fromUndefinedOr(given.flag)),
      O.match({ onNone: () => openingOf("r"), onSome: openingOf })
    )
    const call = followed("open")(path)
    const emptied = writeFile(path, new Uint8Array(0))
    const opened = (resolved: Resolved): Effect.Effect<FileSystem.File> =>
      Effect.sync(() => fileOf({ store, path: resolved.path, opening }))
    return Effect.flatMap(located(call), (resolved) =>
      O.match(resolved.node, {
        onNone: (): Effect.Effect<FileSystem.File, PlatformError.PlatformError> =>
          opening.create ? Effect.andThen(emptied, opened(resolved)) : Effect.fail(fail("NotFound", call)),
        onSome: (node): Effect.Effect<FileSystem.File, PlatformError.PlatformError> => {
          if (!Node.$is("File")(node)) return Effect.fail(fail("BadResource", call))
          if (opening.exclusive) return Effect.fail(fail("AlreadyExists", call))
          return opening.truncate ? Effect.andThen(emptied, opened(resolved)) : opened(resolved)
        }
      })
    )
  }

  return {
    ...absent,
    access: (path) => Effect.asVoid(found(followed("access")(path))),
    chmod: (path) => Effect.asVoid(found(followed("chmod")(path))),
    copyFile: (fromPath, toPath) =>
      Effect.flatMap(found(followed("copyFile")(fromPath)), (source) =>
        Node.$match(source.node, {
          File: ({ bytes }) => writeFile(toPath, bytes),
          Directory: () => Effect.fail(fail("BadResource", followed("copyFile")(fromPath))),
          Link: () => Effect.fail(fail("BadResource", followed("copyFile")(fromPath)))
        })
      ),
    lstat: (path) => Effect.map(found(literal("lstat")(path)), (target) => infoOf(target.node)),
    makeDirectory,
    makeTempDirectory,
    open,
    makeTempDirectoryScoped: (options) =>
      Effect.acquireRelease(makeTempDirectory(options), (path) =>
        remove(path, { recursive: true, force: true }).pipe(
          Effect.ignore({ log: "Debug", message: "a temporary folder was already gone when its scope closed" })
        )
      ),
    readDirectory: (path, options) =>
      Effect.map(folderOf(followed("readDirectory")(path)), (folder) =>
        listing({ store, folder: folder.path, recursive: recursiveAsked(options) })
      ),
    readDirectoryEntries: (path) =>
      Effect.map(folderOf(followed("readDirectoryEntries")(path)), (folder) =>
        A.getSomes(
          A.map(listing({ store, folder: folder.path, recursive: false }), (name) =>
            store.nodes.pipe(
              MutableHashMap.get(childOf(folder.path)(name)),
              O.map((node) => ({ name, type: typeOf(node) }))
            )
          )
        )
      ),
    readFile: (path) =>
      Effect.flatMap(found(followed("readFile")(path)), (target) =>
        Node.$match(target.node, {
          File: ({ bytes }) => Effect.succeed(Uint8Array.from(bytes)),
          Directory: () => Effect.fail(fail("BadResource", followed("readFile")(path))),
          Link: () => Effect.fail(fail("BadResource", followed("readFile")(path)))
        })
      ),
    readLink: (path) =>
      Effect.flatMap(found(literal("readLink")(path)), (target) =>
        Node.$match(target.node, {
          File: () => Effect.fail(fail("InvalidData", literal("readLink")(path))),
          Directory: () => Effect.fail(fail("InvalidData", literal("readLink")(path))),
          Link: (link) => Effect.succeed(link.target)
        })
      ),
    realPath: (path) => Effect.map(found(followed("realPath")(path)), (target) => target.path),
    remove,
    rename,
    stat: (path) => Effect.map(found(followed("stat")(path)), (target) => infoOf(target.node)),
    symlink: (fromPath, toPath) =>
      Effect.flatMap(located(literal("symlink")(toPath)), (resolved) =>
        O.match(resolved.node, {
          onNone: () =>
            Effect.sync(() =>
              place({ store, path: resolved.path, node: Node.Link({ ino: nextIno(store), target: fromPath }) })
            ),
          onSome: () => Effect.fail(fail("AlreadyExists", literal("symlink")(toPath)))
        })
      ),
    utimes: (path) => Effect.asVoid(found(followed("utimes")(path))),
    writeFile
  }
}

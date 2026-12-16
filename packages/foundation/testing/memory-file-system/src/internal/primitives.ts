/**
 * The primitive methods of an in-memory `FileSystem` over one volume: the ones `FileSystem.make` derives the rest
 * from.
 *
 * **Details**
 *
 * Every method resolves its path through the volume's links as a POSIX kernel does and fails with the reason Node's
 * adapter gives on a real disk: `NotFound` for a path that is not there, `AlreadyExists` for one that is,
 * `BadResource` for a file where a folder is needed or the other way round. A method the tests of the packages that
 * use this volume never call (`open`, `watch`, `link`, `chown`, `truncate`, the temporary files) fails `NotFound`, as
 * Effect's no-op file system does.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type * as PlatformError from "effect/PlatformError"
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

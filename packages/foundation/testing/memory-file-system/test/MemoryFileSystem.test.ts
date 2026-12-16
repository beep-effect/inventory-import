/**
 * The in-memory file system keeps its contract: a seed lands with its folders, links resolve as a POSIX kernel resolves
 * them, faults answer in for a method or let the call through, the volume view reads what a program wrote, and each
 * layer build is a fresh volume.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as ByteSize from "effect/ByteSize"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Stream from "effect/Stream"

import {
  Volume,
  die,
  directory,
  failure,
  layer,
  layerWith,
  makeSync,
  symlink
} from "@beep/memory-file-system/MemoryFileSystem"

/** The message a failed call gives, or none when it succeeded. */
const messageOf = <A, R>(effect: Effect.Effect<A, Error, R>): Effect.Effect<O.Option<string>, never, R> =>
  Effect.match(effect, { onFailure: (error) => O.some(error.message), onSuccess: () => O.none() })

describe("@beep/memory-file-system seed", () => {
  it.effect(
    "puts each entry at its path and makes the folders that hold it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({
        "/app/config/.apprc": "port = 8080",
        "/app/bytes.bin": Uint8Array.of(1, 2, 3),
        "/app/empty": directory()
      })
      const text = yield* fileSystem.readFileString("/app/config/.apprc")
      const bytes = yield* fileSystem.readFile("/app/bytes.bin")
      const app = yield* fileSystem.readDirectory("/app")
      const empty = yield* fileSystem.readDirectory("/app/empty")
      const config = yield* fileSystem.stat("/app/config")
      expect(text).toBe("port = 8080")
      expect(bytes).toEqual(Uint8Array.of(1, 2, 3))
      expect(app).toEqual(["bytes.bin", "config", "empty"])
      expect(empty).toEqual([])
      expect(config.type).toBe("Directory")
    })
  )

  it.effect(
    "fails a missing path NotFound and a file read as a folder BadResource",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({ "/a.txt": "a" })
      const missing = yield* messageOf(fileSystem.stat("/missing"))
      const notFolder = yield* messageOf(fileSystem.readDirectory("/a.txt"))
      const exists = yield* fileSystem.exists("/missing")
      assertSome(missing, "NotFound: FileSystem.stat (/missing)")
      assertSome(notFolder, "BadResource: FileSystem.readDirectory (/a.txt)")
      expect(exists).toBe(false)
    })
  )
})

describe("@beep/memory-file-system open", () => {
  it.effect(
    "streams a file's bytes, and an empty file as nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({ "/a.txt": "hello", "/empty.txt": "" })
      const text = yield* fileSystem.stream("/a.txt", { chunkSize: 2 }).pipe(Stream.decodeText(), Stream.mkString)
      const empty = yield* fileSystem.stream("/empty.txt").pipe(Stream.runCollect)
      expect(text).toBe("hello")
      expect(empty).toEqual([])
    })
  )

  it.effect(
    "writes through a sink, appends with the a flag and fails a missing file NotFound",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem, volume } = makeSync({ "/log.txt": "one" })
      yield* Stream.make(Uint8Array.of(104, 105)).pipe(Stream.run(fileSystem.sink("/new.txt")))
      yield* Stream.make(Uint8Array.of(116, 119, 111)).pipe(Stream.run(fileSystem.sink("/log.txt", { flag: "a" })))
      const missing = yield* fileSystem.open("/missing.txt").pipe(Effect.scoped, messageOf)
      assertSome(volume.text("/new.txt"), "hi")
      assertSome(volume.text("/log.txt"), "onetwo")
      assertSome(missing, "NotFound: FileSystem.open (/missing.txt)")
    })
  )

  it.effect(
    "reads at a position without moving the cursor, and seeks",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({ "/a.txt": "abcdef" })
      const decoded = yield* Effect.gen(function* () {
        const file = yield* fileSystem.open("/a.txt")
        const at = yield* file.readAlloc(2, { position: BigInt(3) })
        const first = yield* file.readAlloc(2)
        yield* file.seek(BigInt(5), "start")
        const last = yield* file.readAlloc(4)
        const end = yield* file.readAlloc(4)
        return [at, first, last, end]
      }).pipe(Effect.scoped)
      expect(decoded).toEqual([
        O.some(Uint8Array.of(100, 101)),
        O.some(Uint8Array.of(97, 98)),
        O.some(Uint8Array.of(102)),
        O.none()
      ])
    })
  )
})

describe("@beep/memory-file-system symlink", () => {
  it.effect(
    "follows a link for reads and stat, and reads the link itself with readLink",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({
        "/real/file.txt": "hello",
        "/link.txt": symlink("/real/file.txt"),
        "/real/sibling.txt": symlink("file.txt")
      })
      const throughLink = yield* fileSystem.readFileString("/link.txt")
      const throughSibling = yield* fileSystem.readFileString("/real/sibling.txt")
      const info = yield* fileSystem.stat("/link.txt")
      const target = yield* fileSystem.readLink("/link.txt")
      const real = yield* fileSystem.realPath("/real/sibling.txt")
      expect(throughLink).toBe("hello")
      expect(throughSibling).toBe("hello")
      expect(info.type).toBe("File")
      expect(target).toBe("/real/file.txt")
      expect(real).toBe("/real/file.txt")
    })
  )

  it.effect(
    "lstat reports the UTF-8 byte size of a symlink target",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({ "/é😀": "x", "/link": symlink("/é😀") })
      const link = yield* fileSystem.lstat("/link")
      const file = yield* fileSystem.stat("/link")
      expect(link.type).toBe("SymbolicLink")
      expect(ByteSize.toNumberUnsafe(link.size)).toBe(7)
      expect(ByteSize.toNumberUnsafe(file.size)).toBe(1)
    })
  )

  it.effect(
    "resolves a path through a linked folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({ "/real/a.txt": "a", "/alias": symlink("/real") })
      const text = yield* fileSystem.readFileString("/alias/a.txt")
      const names = yield* fileSystem.readDirectory("/alias")
      const real = yield* fileSystem.realPath("/alias/a.txt")
      expect(text).toBe("a")
      expect(names).toEqual(["a.txt"])
      expect(real).toBe("/real/a.txt")
    })
  )

  it.effect(
    "fails a dangling link NotFound, a link cycle, and readLink on a file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({
        "/dangling": symlink("/nowhere"),
        "/a": symlink("/b"),
        "/b": symlink("/a"),
        "/f": ""
      })
      const dangling = yield* messageOf(fileSystem.stat("/dangling"))
      const exists = yield* fileSystem.exists("/dangling")
      const cycle = yield* messageOf(fileSystem.realPath("/a"))
      const notLink = yield* messageOf(fileSystem.readLink("/f"))
      assertSome(dangling, "NotFound: FileSystem.stat (/dangling)")
      expect(exists).toBe(false)
      assertSome(cycle, "BadResource: FileSystem.realPath (/a)")
      assertSome(notLink, "InvalidData: FileSystem.readLink (/f)")
    })
  )
})

describe("@beep/memory-file-system faults", () => {
  it.effect(
    "answers in the method's place, or lets the call through when the handler declines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync(
        { "/locked/a.txt": "", "/open/b.txt": "" },
        {
          faults: {
            readDirectory: (path) =>
              path === "/locked"
                ? Effect.fail(failure("PermissionDenied", { method: "readDirectory", path }))
                : undefined
          }
        }
      )
      const locked = yield* messageOf(fileSystem.readDirectory("/locked"))
      const open = yield* fileSystem.readDirectory("/open")
      assertSome(locked, "PermissionDenied: FileSystem.readDirectory (/locked)")
      expect(open).toEqual(["b.txt"])
    })
  )

  it.effect(
    "lays a primitive fault under what FileSystem derives from it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync(
        { "/a.txt": "a" },
        { faults: { readFile: (path) => Effect.fail(failure("Unknown", { method: "readFile", path })) } }
      )
      const derived = yield* messageOf(fileSystem.readFileString("/a.txt"))
      assertSome(derived, "Unknown: FileSystem.readFile (/a.txt)")
    })
  )

  it.effect(
    "replaces a derived method with its own fault",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({ "/a.txt": "a" }, { faults: { exists: () => Effect.succeed(false) } })
      const exists = yield* fileSystem.exists("/a.txt")
      const text = yield* fileSystem.readFileString("/a.txt")
      expect(exists).toBe(false)
      expect(text).toBe("a")
    })
  )

  it.effect(
    "hands a factory the unfaulted file system",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync(
        { "/a.txt": "a" },
        {
          faults: (base) => ({
            readFileString: (path) => Effect.map(base.readFileString(path), (text) => `${text}!`)
          })
        }
      )
      const text = yield* fileSystem.readFileString("/a.txt")
      expect(text).toBe("a!")
    })
  )

  it.effect(
    "dies with the defect die names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({}, { faults: { remove: die("never removed") } })
      const exit = yield* Effect.exit(fileSystem.remove("/a"))
      expect(Exit.hasDies(exit)).toBe(true)
    })
  )

  it("carries the system's own words when a test gives them", () => {
    expect(
      failure("Unknown", { method: "writeFile", path: "/ro/a", description: "EROFS: read-only file system" }).message
    ).toBe("Unknown: FileSystem.writeFile (/ro/a): EROFS: read-only file system")
  })
})

describe("@beep/memory-file-system Volume", () => {
  it.effect(
    "reads what a program wrote, sorted, without following links",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const handle = makeSync({ "/b.txt": "b", "/link": symlink("/b.txt"), "/dir": directory() })
      yield* handle.fileSystem.writeFileString("/dir/a.txt", "a")
      expect(handle.volume.paths()).toEqual(["/b.txt", "/dir/a.txt"])
      expect(handle.volume.text("/dir/a.txt")).toEqual(O.some("a"))
      expect(handle.volume.text("/link")).toEqual(O.none())
      expect(handle.volume.has("/link")).toBe(true)
      expect(handle.volume.has("/missing")).toBe(false)
    })
  )

  it.effect(
    "makes folders, renames and removes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem, volume } = makeSync()
      yield* fileSystem.makeDirectory("/x/y", { recursive: true })
      yield* fileSystem.writeFileString("/x/y/z.txt", "z")
      yield* fileSystem.rename("/x/y/z.txt", "/x/z.txt")
      expect(volume.paths()).toEqual(["/x/z.txt"])
      yield* fileSystem.remove("/x", { recursive: true })
      expect(volume.has("/x")).toBe(false)
      const orphan = yield* messageOf(fileSystem.writeFileString("/no/parent.txt", ""))
      assertSome(orphan, "NotFound: FileSystem.writeFile (/no/parent.txt)")
    })
  )
})

/** A program run once against a fresh build of a layer, the layer's scope closed after it. */
const inBuildOf =
  <ROut>(built: Layer.Layer<ROut>) =>
  <A, E>(program: Effect.Effect<A, E, ROut>): Effect.Effect<A, E> =>
    Layer.build(built).pipe(
      Effect.flatMap((context) => Effect.provideContext(program, context)),
      Effect.scoped
    )

describe("@beep/memory-file-system layer", () => {
  it.effect(
    "provides a fresh volume each build",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const write = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const before = yield* fs.exists("/note.txt")
        yield* fs.writeFileString("/note.txt", "kept")
        const volume = yield* Volume
        return { before, after: volume.text("/note.txt") }
      })
      const first = yield* inBuildOf(layer)(write)
      const second = yield* inBuildOf(layer)(write)
      expect(first).toEqual({ before: false, after: O.some("kept") })
      expect(second).toEqual({ before: false, after: O.some("kept") })
    })
  )

  it.effect(
    "seeds each build of layerWith afresh",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const seeded = layerWith({ "/a.txt": "a" })
      const removeAndCount = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const volume = yield* Volume
        const count = volume.paths().length
        yield* fs.remove("/a.txt")
        return count
      })
      const first = yield* inBuildOf(seeded)(removeAndCount)
      const second = yield* inBuildOf(seeded)(removeAndCount)
      expect(first).toBe(1)
      expect(second).toBe(1)
    })
  )

  it.effect(
    "keeps one volume in a handle's layer however often it is built",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const handle = makeSync()
      const write = Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        yield* fs.writeFileString("/n.txt", "n")
      })
      yield* inBuildOf(handle.layer)(write)
      yield* inBuildOf(Layer.fresh(handle.layer))(Effect.void)
      expect(handle.volume.paths()).toEqual(["/n.txt"])
    })
  )
})

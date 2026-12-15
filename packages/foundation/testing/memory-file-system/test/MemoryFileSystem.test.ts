/**
 * The in-memory file system keeps its contract: a seed lands with its folders, links resolve as a POSIX kernel resolves
 * them, faults answer in for a method or let the call through, the volume view reads what a program wrote, and each
 * layer build is a fresh volume.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"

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
      expect(yield* fileSystem.readFileString("/app/config/.apprc")).toBe("port = 8080")
      expect(yield* fileSystem.readFile("/app/bytes.bin")).toEqual(Uint8Array.of(1, 2, 3))
      expect(yield* fileSystem.readDirectory("/app")).toEqual(["bytes.bin", "config", "empty"])
      expect(yield* fileSystem.readDirectory("/app/empty")).toEqual([])
      expect((yield* fileSystem.stat("/app/config")).type).toBe("Directory")
    })
  )

  it.effect(
    "fails a missing path NotFound and a file read as a folder BadResource",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({ "/a.txt": "a" })
      expect(yield* messageOf(fileSystem.stat("/missing"))).toEqual(O.some("NotFound: FileSystem.stat (/missing)"))
      expect(O.isSome(yield* messageOf(fileSystem.readDirectory("/a.txt")))).toBe(true)
      expect(yield* fileSystem.exists("/missing")).toBe(false)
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
      expect(yield* fileSystem.readFileString("/link.txt")).toBe("hello")
      expect(yield* fileSystem.readFileString("/real/sibling.txt")).toBe("hello")
      expect((yield* fileSystem.stat("/link.txt")).type).toBe("File")
      expect(yield* fileSystem.readLink("/link.txt")).toBe("/real/file.txt")
      expect(yield* fileSystem.realPath("/real/sibling.txt")).toBe("/real/file.txt")
    })
  )

  it.effect(
    "resolves a path through a linked folder",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({ "/real/a.txt": "a", "/alias": symlink("/real") })
      expect(yield* fileSystem.readFileString("/alias/a.txt")).toBe("a")
      expect(yield* fileSystem.readDirectory("/alias")).toEqual(["a.txt"])
      expect(yield* fileSystem.realPath("/alias/a.txt")).toBe("/real/a.txt")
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
      expect(yield* messageOf(fileSystem.stat("/dangling"))).toEqual(O.some("NotFound: FileSystem.stat (/dangling)"))
      expect(yield* fileSystem.exists("/dangling")).toBe(false)
      expect(O.isSome(yield* messageOf(fileSystem.realPath("/a")))).toBe(true)
      expect(O.isSome(yield* messageOf(fileSystem.readLink("/f")))).toBe(true)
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
      expect(yield* messageOf(fileSystem.readDirectory("/locked"))).toEqual(
        O.some("PermissionDenied: FileSystem.readDirectory (/locked)")
      )
      expect(yield* fileSystem.readDirectory("/open")).toEqual(["b.txt"])
    })
  )

  it.effect(
    "lays a primitive fault under what FileSystem derives from it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync(
        { "/a.txt": "a" },
        { faults: { readFile: (path) => Effect.fail(failure("Unknown", { method: "readFile", path })) } }
      )
      expect(O.isSome(yield* messageOf(fileSystem.readFileString("/a.txt")))).toBe(true)
    })
  )

  it.effect(
    "replaces a derived method with its own fault",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const { fileSystem } = makeSync({ "/a.txt": "a" }, { faults: { exists: () => Effect.succeed(false) } })
      expect(yield* fileSystem.exists("/a.txt")).toBe(false)
      expect(yield* fileSystem.readFileString("/a.txt")).toBe("a")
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
      expect(yield* fileSystem.readFileString("/a.txt")).toBe("a!")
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
      expect(O.isSome(yield* messageOf(fileSystem.writeFileString("/no/parent.txt", "")))).toBe(true)
    })
  )
})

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
      const first = yield* Effect.provide(write, layer)
      const second = yield* Effect.provide(write, layer)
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
      expect(yield* Effect.provide(removeAndCount, seeded)).toBe(1)
      expect(yield* Effect.provide(removeAndCount, seeded)).toBe(1)
    })
  )

  it.effect(
    "keeps one volume in a handle's layer however often it is built",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const handle = makeSync()
      const write = Effect.flatMap(FileSystem.FileSystem.asEffect(), (fs) => fs.writeFileString("/n.txt", "n"))
      yield* Effect.provide(write, handle.layer)
      yield* Effect.provide(Effect.void, Layer.fresh(handle.layer))
      expect(handle.volume.paths()).toEqual(["/n.txt"])
    })
  )
})

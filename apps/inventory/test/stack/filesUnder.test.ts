/**
 * The walk and the secret search of the stack test, over a file system that changes while it is read, as a running
 * local stack's does. No stack is started here.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as PlatformError from "effect/PlatformError"

import type { FaultsFactory } from "@beep/memory-file-system/MemoryFileSystem"
import { failure, makeSync } from "@beep/memory-file-system/MemoryFileSystem"

import { filesHolding, filesUnder } from "./filesUnder.ts"

const folder = "/local/worker"
const database = `${folder}/a.sqlite`
const wal = `${database}-wal`
const other = "/local/z.json"
const secret = "the-minted-secret"

/** A folder with one database and its empty `-wal` file, and one file beside it. */
const files = { [database]: "pages", [wal]: "", [other]: "{}" }

/** A file system that starts with the files, and what happens to them as they are read. */
const running = (given: { readonly files: Readonly<Record<string, string>>; readonly faults: FaultsFactory }) =>
  Effect.provideService(FileSystem.FileSystem, makeSync(given.files, { faults: given.faults }).fileSystem)

/** A file that goes, and what takes it away. */
interface Loss {
  readonly gone: string
  readonly take: (base: FileSystem.FileSystem) => Effect.Effect<void, PlatformError.PlatformError>
}

const removed = (gone: string): Loss => ({ gone, take: (base) => base.remove(gone) })

/** The file is listed, then lost before it is looked at. */
const goneAtLook =
  ({ gone, take }: Loss): FaultsFactory =>
  (base) => ({
    stat: (path) => (path === gone ? Effect.andThen(take(base), base.stat(gone)) : undefined)
  })

/** The file is listed and looked at, then lost before it is read. */
const goneAtRead =
  ({ gone, take }: Loss): FaultsFactory =>
  (base) => ({
    readFile: (path) => (path === gone ? Effect.andThen(take(base), base.readFile(gone)) : undefined)
  })

/** The same in every search: each listing finds the files there again. */
const everyTime =
  (given: { readonly faults: FaultsFactory; readonly back: ReadonlyArray<string> }): FaultsFactory =>
  (base) => ({
    ...given.faults(base),
    readDirectory: (path) =>
      Effect.forEach(given.back, (file) => base.writeFileString(file, ""), { concurrency: 1, discard: true }).pipe(
        Effect.andThen(base.readDirectory(path))
      )
  })

const denied = (method: string) => Effect.fail(failure("PermissionDenied", { method, path: folder }))

describe("filesUnder", () => {
  it.effect(
    "a listed file that is gone before it is looked at counts as not there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const found = yield* filesUnder("/local").pipe(running({ files, faults: goneAtLook(removed(wal)) }))
      expect(found).toEqual([database, other])
    })
  )

  it.effect(
    "a folder that is gone before it is listed counts as not there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const faults: FaultsFactory = (base) => ({
        readDirectory: (path) =>
          path === folder
            ? Effect.andThen(base.remove(folder, { recursive: true }), base.readDirectory(folder))
            : undefined
      })
      const found = yield* filesUnder("/local").pipe(running({ files, faults }))
      expect(found).toEqual([other])
    })
  )

  it.effect(
    "a folder that was never there holds no file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const found = yield* filesUnder("/elsewhere").pipe(running({ files, faults: () => ({}) }))
      expect(found).toEqual([])
    })
  )

  it.effect.each<{ readonly call: string; readonly faults: FaultsFactory }>([
    { call: "stat", faults: () => ({ stat: (path) => (path === folder ? denied("stat") : undefined) }) },
    {
      call: "readDirectory",
      faults: () => ({ readDirectory: (path) => (path === folder ? denied("readDirectory") : undefined) })
    }
  ])(
    "any other refusal of $call still fails",
    Effect.fnUntraced(function* ({ call, faults }): Effect.fn.Return<void, ReadonlyArray<string>> {
      const error = yield* filesUnder("/local").pipe(running({ files, faults }), Effect.flip)
      expect(error.message).toContain(`PermissionDenied: FileSystem.${call}`)
    })
  )
})

const goneAt = [
  { call: "stat", gone: goneAtLook },
  { call: "readFile", gone: goneAtRead }
] as const

describe("filesHolding", () => {
  it.effect.each(goneAt)(
    "names the file that holds the text, though $call finds another gone",
    Effect.fnUntraced(function* ({ gone }): Effect.fn.Return<void, PlatformError.PlatformError> {
      const holding = yield* filesHolding({ dir: "/local", text: "pages" }).pipe(
        running({ files, faults: everyTime({ faults: gone(removed(other)), back: [other] }) })
      )
      expect(holding).toEqual([database])
    })
  )

  it.effect.each(goneAt)(
    "says none though $call finds the -wal file gone in every search, once the database was read",
    Effect.fnUntraced(function* ({ gone }): Effect.fn.Return<void, PlatformError.PlatformError> {
      const holding = yield* filesHolding({ dir: "/local", text: secret }).pipe(
        running({ files, faults: everyTime({ faults: gone(removed(wal)), back: [wal] }) })
      )
      expect(holding).toEqual([])
    })
  )

  it.effect.each(goneAt)(
    "finds a text SQLite moved into the database just before $call finds the -wal file gone",
    Effect.fnUntraced(function* ({ gone }): Effect.fn.Return<void, PlatformError.PlatformError> {
      const lastClose: Loss["take"] = (base) => Effect.andThen(base.writeFileString(database, secret), base.remove(wal))
      const holding = yield* filesHolding({ dir: "/local", text: secret }).pipe(
        running({ files: { ...files, [wal]: secret }, faults: gone({ gone: wal, take: lastClose }) })
      )
      expect(holding).toEqual([database])
    })
  )

  it.effect.each(goneAt)(
    "says none once a search has read every file it listed, after one that $call found gone",
    Effect.fnUntraced(function* ({ gone }): Effect.fn.Return<void, PlatformError.PlatformError> {
      const holding = yield* filesHolding({ dir: "/local", text: secret }).pipe(
        running({ files, faults: gone(removed(other)) })
      )
      expect(holding).toEqual([])
    })
  )

  it.effect(
    "finds a text whose listed file went to a name the walk did not list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const moved = `${folder}/moved`
      const faults = goneAtLook({ gone: other, take: (base) => base.rename(other, moved) })
      const holding = yield* filesHolding({ dir: "/local", text: secret }).pipe(
        running({ files: { ...files, [other]: secret }, faults })
      )
      expect(holding).toEqual([moved])
    })
  )

  it.effect(
    "finds a text SQLite moves into the database between the two reads",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      // Whichever of the two is read first, the move comes right after that read, and the `-wal` file stays, empty.
      const faults: FaultsFactory = (base) => ({
        readFile: (path) =>
          path === other
            ? undefined
            : base
                .readFile(path)
                .pipe(Effect.tap(base.writeFileString(database, secret)), Effect.tap(base.writeFileString(wal, "")))
      })
      const holding = yield* filesHolding({ dir: "/local", text: secret }).pipe(
        running({ files: { ...files, [wal]: secret }, faults })
      )
      expect(holding).toEqual([wal, database])
    })
  )

  it.effect.each(goneAt)(
    "fails, naming the file, when $call finds one that is no -wal file gone in every search",
    Effect.fnUntraced(function* ({ call, gone }): Effect.fn.Return<void, ReadonlyArray<string>> {
      const error = yield* filesHolding({ dir: "/local", text: secret }).pipe(
        running({ files, faults: everyTime({ faults: gone(removed(other)), back: [other] }) }),
        Effect.flip
      )
      expect(error.message).toContain(`NotFound: FileSystem.${call} (${other})`)
    })
  )

  it.effect.each(goneAt)(
    "fails, naming the -wal file, when $call finds it gone with its database in every search",
    Effect.fnUntraced(function* ({ call, gone }): Effect.fn.Return<void, ReadonlyArray<string>> {
      const both: Loss["take"] = (base) => Effect.andThen(base.remove(wal), base.remove(database))
      const error = yield* filesHolding({ dir: "/local", text: secret }).pipe(
        running({ files, faults: everyTime({ faults: gone({ gone: wal, take: both }), back: [wal, database] }) }),
        Effect.flip
      )
      expect(error.message).toContain(`NotFound: FileSystem.${call} (${wal})`)
    })
  )
})

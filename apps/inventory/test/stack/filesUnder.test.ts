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

/** A folder with one database and its `-wal` file, and what happens to them as they are read. */
const running = (given: { readonly walHolds: string; readonly faults: FaultsFactory }) =>
  Effect.provideService(
    FileSystem.FileSystem,
    makeSync({ [database]: "pages", [wal]: given.walHolds, [other]: "{}" }, { faults: given.faults }).fileSystem
  )

/** The `-wal` file is listed, then deleted before it is looked at. */
const goneAtLook: FaultsFactory = (base) => ({
  stat: (path) => (path === wal ? Effect.andThen(base.remove(wal), base.stat(wal)) : undefined)
})

/** The `-wal` file is listed and looked at, then deleted before it is read. */
const goneAtRead: FaultsFactory = (base) => ({
  readFile: (path) => (path === wal ? Effect.andThen(base.remove(wal), base.readFile(wal)) : undefined)
})

/** The same in every search: each listing finds a new `-wal` file. */
const everyTime =
  (gone: FaultsFactory): FaultsFactory =>
  (base) => ({
    ...gone(base),
    readDirectory: (path) => Effect.andThen(base.writeFileString(wal, ""), base.readDirectory(path))
  })

const denied = (method: string) => Effect.fail(failure("PermissionDenied", { method, path: folder }))

describe("filesUnder", () => {
  it.effect(
    "a listed file that is gone before it is looked at counts as not there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const files = yield* filesUnder("/local").pipe(running({ walHolds: "", faults: goneAtLook }))
      expect(files).toEqual([database, other])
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
      const files = yield* filesUnder("/local").pipe(running({ walHolds: "", faults }))
      expect(files).toEqual([other])
    })
  )

  it.effect(
    "a folder that was never there holds no file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const files = yield* filesUnder("/elsewhere").pipe(running({ walHolds: "", faults: () => ({}) }))
      expect(files).toEqual([])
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
      const error = yield* filesUnder("/local").pipe(running({ walHolds: "", faults }), Effect.flip)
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
        running({ walHolds: "", faults: everyTime(gone) })
      )
      expect(holding).toEqual([database])
    })
  )

  it.effect.each(goneAt)(
    "says none once a search has read every file it listed, after one that $call found gone",
    Effect.fnUntraced(function* ({ gone }): Effect.fn.Return<void, PlatformError.PlatformError> {
      const holding = yield* filesHolding({ dir: "/local", text: secret }).pipe(running({ walHolds: "", faults: gone }))
      expect(holding).toEqual([])
    })
  )

  it.effect(
    "finds a text whose listed file went to a name the walk did not list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PlatformError.PlatformError> {
      const moved = `${folder}/moved`
      const faults: FaultsFactory = (base) => ({
        stat: (path) => (path === wal ? Effect.andThen(base.rename(wal, moved), base.stat(wal)) : undefined)
      })
      const holding = yield* filesHolding({ dir: "/local", text: secret }).pipe(running({ walHolds: secret, faults }))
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
      const holding = yield* filesHolding({ dir: "/local", text: secret }).pipe(running({ walHolds: secret, faults }))
      expect(holding).toEqual([wal, database])
    })
  )

  it.effect.each(goneAt)(
    "fails, naming the file, when $call finds one gone in every search",
    Effect.fnUntraced(function* ({ call, gone }): Effect.fn.Return<void, ReadonlyArray<string>> {
      const error = yield* filesHolding({ dir: "/local", text: secret }).pipe(
        running({ walHolds: "", faults: everyTime(gone) }),
        Effect.flip
      )
      expect(error.message).toContain(`NotFound: FileSystem.${call} (${wal})`)
    })
  )
})

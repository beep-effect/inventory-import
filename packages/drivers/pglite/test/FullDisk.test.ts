/**
 * The browser refuses to store the files of an edit that already ran in memory. The edit must neither be reported as
 * saved nor come back later, and the last save must stay readable.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import { pgTable, text } from "drizzle-orm/pg-core"

import type { DatabaseShape } from "@beep/pglite/Database"
import { Database, DatabaseFailure } from "@beep/pglite/Database"

import { indexedDbTwin } from "./support/IndexedDb.twin.ts"
import { webLocksTwin } from "./support/WebLocks.twin.ts"

const name = "private-full"
const dataDir = `idb://${name}`
const stored = `/pglite/${name}`
const reserve = { name: `${stored}-reserve`, bytes: 8_000_000 }
const note = pgTable("note", { value: text().primaryKey() })
const first = ["create table note(value text primary key)"]
const second = ["alter table note add column kind text not null default 'plain'"]

const opened = (
  migrations: ReadonlyArray<ReadonlyArray<string>>
): Effect.Effect<DatabaseShape, DatabaseFailure, Scope.Scope> =>
  Layer.build(Database.layer({ dataDir, migrations, reserve, beforeOpen: Effect.void })).pipe(
    Effect.map((context) => Context.get(context, Database))
  )
const write = ({ db, value }: { readonly db: DatabaseShape; readonly value: string }) =>
  db.transaction((tx) => tx.insert(note).values({ value }))
const many = A.makeBy(20_000, (at) => ({ value: `row ${at}` }))
/** Saves a file too large for one statement, as the app saves a person's. */
const writeAll = (db: DatabaseShape) =>
  db.transaction((tx) =>
    Effect.forEach(A.chunksOf(many, 1000), (rows) => tx.insert(note).values(rows), { discard: true, concurrency: 1 })
  )
const notes = (db: DatabaseShape) =>
  db
    .transaction((tx) => tx.select({ value: note.value }).from(note).orderBy(note.value))
    .pipe(Effect.map(A.map((row) => row.value)))

/** The locks go last, after every database of the test let its own go. */
const browserTwin = Effect.gen(function* () {
  const { held } = yield* webLocksTwin
  const disk = yield* indexedDbTwin
  return { ...disk, held }
})
const full = DatabaseFailure.make({ during: "Transaction", because: "Full" })

it.live(
  "keeps a refused edit out of the last save, also after room was made",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    yield* Effect.gen(function* () {
      const db = yield* opened([first])
      yield* write({ db: db, value: "saved" })
      disk.leave(0)
      const refusal = yield* write({ db: db, value: "refused" }).pipe(Effect.flip, Effect.orDie)
      expect(refusal).toEqual(full)
      disk.free()
      // The engine still holds the refused edit in memory. One more statement would store it.
      const later = yield* notes(db).pipe(Effect.flip, Effect.orDie)
      expect(later).toEqual(full)
      const closed = yield* db.access
      expect(closed).toEqual(O.none())
    }).pipe(Effect.scoped)
    const again = yield* opened([first])
    const kept = yield* notes(again)
    expect(kept).toEqual(["saved"])
  }),
  30_000
)

it.live(
  "opens the last save again under the same lock and saves the next edit",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    yield* Effect.gen(function* () {
      const db = yield* opened([first])
      yield* write({ db: db, value: "saved" })
      disk.leave(0)
      yield* write({ db: db, value: "refused" }).pipe(Effect.flip, Effect.orDie)
      yield* db.discard
      expect(disk.held()).toEqual([dataDir])
      disk.free()
      yield* db.open("Writing")
      const kept = yield* notes(db)
      expect(kept).toEqual(["saved"])
      yield* write({ db: db, value: "next" })
    }).pipe(Effect.scoped)
    const again = yield* opened([first])
    const both = yield* notes(again)
    expect(both).toEqual(["next", "saved"])
  }),
  30_000
)

it.live(
  "stores nothing of a transaction before its commit, and then all of it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    const db = yield* opened([first])
    yield* db.transaction(
      Effect.fnUntraced(function* (tx): Effect.fn.Return<void, unknown> {
        // A copy after any of these statements would be refused, and the commit with it.
        disk.leave(0)
        yield* tx.insert(note).values({ value: "one" })
        yield* tx.insert(note).values({ value: "two" })
        disk.free()
      })
    )
    yield* db.open("Writing")
    const kept = yield* notes(db)
    expect(kept).toEqual(["one", "two"])
  }),
  30_000
)

it.live(
  "answers a save once its files are stored, and a crash before that leaves the save before it whole",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    const db = yield* opened([first])
    yield* write({ db: db, value: "saved" })
    const answered = MutableRef.make(false)
    const arrived = yield* disk.hold
    const save = yield* db
      .transaction(
        Effect.fnUntraced(function* (tx): Effect.fn.Return<void, unknown> {
          yield* tx.insert(note).values({ value: "one" })
          yield* tx.insert(note).values({ value: "two" })
        })
      )
      .pipe(Effect.andThen(Effect.sync(() => MutableRef.set(answered, true))), Effect.forkChild)
    const store = yield* arrived
    // The engine has committed in memory. Whoever opens the database now finds what a crash would have left.
    expect(MutableRef.get(answered)).toBe(false)
    const crashed = yield* opened([first]).pipe(Effect.flatMap(notes), Effect.scoped)
    expect(crashed).toEqual(["saved"])
    yield* store
    yield* Fiber.join(save)
    expect(MutableRef.get(answered)).toBe(true)
    const later = yield* opened([first]).pipe(Effect.flatMap(notes), Effect.scoped)
    expect(later).toEqual(["one", "saved", "two"])
  }),
  30_000
)

it.live(
  "says that the disk filled while a file was saved, and saves the whole file once there is room",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    const db = yield* opened([first])
    yield* write({ db: db, value: "saved" })
    disk.leave(500_000)
    // It is the copy after the commit that is refused, so no rollback follows.
    const refusal = yield* writeAll(db).pipe(Effect.flip, Effect.orDie)
    expect(refusal).toEqual(full)
    disk.free()
    yield* db.open("Writing")
    const kept = yield* notes(db)
    expect(kept).toEqual(["saved"])
    yield* writeAll(db)
    const all = yield* notes(db)
    expect(all).toHaveLength(many.length + 1)
  }),
  30_000
)

it.live(
  "opens again in little room after a large save, once the log was shortened",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    const db = yield* opened([first])
    yield* writeAll(db)
    yield* db.shortenLog
    disk.leave(0)
    yield* write({ db: db, value: "refused" }).pipe(Effect.flip, Effect.orDie)
    yield* db.discard
    // Every opening writes one log file of 16 MB, whose empty part a browser packs and the twin does not. Repeating the
    // large save as well takes more than 20 MB.
    disk.leave(18_000_000)
    yield* db.open("Writing")
    const all = yield* notes(db)
    expect(all).toHaveLength(many.length)
  }),
  30_000
)

it.live(
  "opens for reading only on a full disk, and says so when a change is tried",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    yield* opened([first]).pipe(
      Effect.flatMap((db) => write({ db: db, value: "saved" })),
      Effect.scoped
    )
    const before = disk.stored(stored)
    disk.leave(0)
    const db = yield* opened([first, second])
    const access = yield* db.access
    expect(access).toEqual(O.some("Reading"))
    const kept = yield* notes(db)
    expect(kept).toEqual(["saved"])
    const refusal = yield* write({ db: db, value: "refused" }).pipe(Effect.flip, Effect.orDie)
    expect(refusal).toEqual(DatabaseFailure.make({ during: "ReadOnly", because: "Full" }))
    expect(disk.stored(stored)).toEqual(before)
    disk.free()
    yield* db.open("Writing")
    yield* write({ db: db, value: "next" })
    const both = yield* notes(db)
    expect(both).toEqual(["next", "saved"])
  }),
  30_000
)

it.live(
  "tells a full disk from any other refusal",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    const db = yield* opened([first])
    yield* write({ db: db, value: "saved" })
    const twice = yield* write({ db: db, value: "saved" }).pipe(Effect.flip, Effect.orDie)
    expect(twice.because).toBe("Refused")
    const access = yield* db.access
    expect(access).toEqual(O.some("Writing"))
    disk.refuseWith("UnknownError")
    disk.leave(0)
    const refusal = yield* write({ db: db, value: "refused" }).pipe(Effect.flip, Effect.orDie)
    expect(refusal.because).toBe("Refused")
    const closed = yield* db.access
    expect(closed).toEqual(O.none())
  }),
  30_000
)

it.live(
  "keeps one reserve beside the database and gives it up, and a tab closed after that opens the last save",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    yield* Effect.gen(function* () {
      const db = yield* opened([first])
      yield* write({ db: db, value: "saved" })
      yield* db.keepReserve
      expect(disk.stored(reserve.name)).toEqual(O.some(reserve.bytes))
      disk.leave(0)
      // One that is there is not written again, so this asks for no room.
      yield* db.keepReserve
      yield* write({ db: db, value: "refused" }).pipe(Effect.flip, Effect.orDie)
      yield* db.discard
      yield* db.giveUpReserve
      expect(disk.stored(reserve.name)).toEqual(O.none())
    }).pipe(Effect.scoped)
    // The tab closed before the second try. The next one finds the last save.
    const again = yield* opened([first])
    const kept = yield* notes(again)
    expect(kept).toEqual(["saved"])
  }),
  30_000
)

it.live(
  "says that a reserve did not fit",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    const db = yield* opened([first])
    disk.leave(1000)
    const refusal = yield* db.keepReserve.pipe(Effect.flip, Effect.orDie)
    expect(refusal).toEqual(full)
    expect(disk.stored(reserve.name)).toEqual(O.some(0))
    yield* db.giveUpReserve
    expect(disk.stored(reserve.name)).toEqual(O.none())
  }),
  30_000
)

// Breaks when a rollback's own files are copied unwatched: the refusal would be told as the duplicate alone, and the
// database would go on over files that were never stored.
it.live(
  "says that the disk is full when the files of a rolled back save cannot be stored either",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    const db = yield* opened([first])
    yield* write({ db: db, value: "saved" })
    disk.leave(0)
    // The rows before the duplicate change files. Without them the rollback would have nothing to store.
    const rows = A.take(many, 1000)
    const refusal = yield* db
      .transaction((tx) =>
        tx
          .insert(note)
          .values(rows)
          .pipe(Effect.andThen(tx.insert(note).values({ value: "saved" })))
      )
      .pipe(Effect.flip, Effect.orDie)
    expect(refusal).toEqual(full)
    const access = yield* db.access
    expect(access).toEqual(O.none())
  }),
  30_000
)

// Breaks when the engine's transaction goes on after one refused file: the other files of the refused save would be
// stored beside those of the save before.
it.live.each([true, false])(
  "leaves the save before whole when one file of a copy is refused (by a throw: %s)",
  Effect.fnUntraced(function* (throws): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    yield* Effect.gen(function* () {
      const db = yield* opened([first])
      yield* write({ db: db, value: "saved" })
      const before = disk.stored(stored)
      disk.spoilNext({ throws })
      const refusal = yield* writeAll(db).pipe(Effect.flip, Effect.orDie)
      expect(refusal.because).toBe("Refused")
      expect(disk.stored(stored)).toEqual(before)
    }).pipe(Effect.scoped)
    const again = yield* opened([first])
    const kept = yield* notes(again)
    expect(kept).toEqual(["saved"])
  }),
  30_000
)

// Breaks when the engine's transaction has ended before it removes the last file of a refused copy: the browser throws
// then. The engine does not catch it, so this run ends with an uncaught error, as a browser's worker would.
it.live(
  "tells of a refused copy that also removes a file",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Scope.Scope> {
    const disk = yield* browserTwin
    yield* opened([first]).pipe(Effect.flatMap(writeAll), Effect.scoped)
    // The opening stores its own files first. The copy after it holds the migration: a table of many rows has a second
    // file, which goes with its rows.
    const arrived = yield* disk.hold
    const opening = yield* opened([first, ["truncate note"]]).pipe(Effect.scoped, Effect.flip, Effect.forkChild)
    const store = yield* arrived
    disk.spoilNext({ throws: true })
    yield* store
    const refusal = yield* Fiber.join(opening).pipe(Effect.orDie)
    expect(refusal.because).toBe("Refused")
    const again = yield* opened([first])
    const kept = yield* notes(again)
    expect(kept).toHaveLength(many.length)
  }),
  30_000
)

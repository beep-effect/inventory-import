/**
 * An incoming write reaches the owner between an edit and its unsent action. It must wait for rollback.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node/NodeFileSystem"
import { expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"

import { pgTable, text } from "drizzle-orm/pg-core"

import { Database, DatabaseFailure } from "@beep/pglite/Database"

const draft = pgTable("draft", { value: text().primaryKey() })
const pending = pgTable("pending", { id: text().primaryKey() })
const incoming = pgTable("incoming", { value: text().primaryKey() })
const migrations = [
  [
    "create table draft(value text primary key)",
    "create table pending(id text primary key)",
    "create table incoming(value text primary key)",
    "insert into pending values ('prior')"
  ]
]

it.layer(Database.layer({ dataDir: "memory://", migrations, beforeOpen: Effect.void }))(
  "One Effect connection",
  (it) => {
    it.effect(
      "keeps another writer out until the refused edit rolls back",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, DatabaseFailure, Database> {
        const db = yield* Database
        const restricted = yield* db.transaction((tx) =>
          Effect.succeed(!("transaction" in tx || "execute" in tx || "$client" in tx))
        )
        expect(restricted).toBe(true)
        const wrote = yield* Deferred.make<void>()
        const attempted = yield* Deferred.make<void>()
        const edit = yield* db
          .transaction((tx) =>
            tx
              .insert(draft)
              .values({ value: "3999" })
              .pipe(
                Effect.andThen(Deferred.succeed(wrote, undefined)),
                Effect.andThen(Deferred.await(attempted)),
                Effect.andThen(tx.insert(pending).values({ id: "prior" }))
              )
          )
          .pipe(Effect.asVoid, Effect.flip, Effect.orDie, Effect.forkChild)
        yield* Deferred.await(wrote)
        const other = yield* Deferred.succeed(attempted, undefined).pipe(
          Effect.andThen(db.transaction((tx) => tx.insert(incoming).values({ value: "new" }))),
          Effect.forkChild
        )
        const problem = yield* Fiber.join(edit)
        expect(problem.during).toBe("Transaction")
        yield* Fiber.join(other)
        const draftRows = yield* db.transaction((tx) => tx.select().from(draft))
        expect(draftRows).toEqual([])
        const pendingRows = yield* db.transaction((tx) => tx.select().from(pending))
        expect(pendingRows).toEqual([{ id: "prior" }])
        const incomingRows = yield* db.transaction((tx) => tx.select().from(incoming))
        expect(incomingRows).toEqual([{ value: "new" }])
      })
    )
  }
)

it.layer(NodeFileSystem.layer)("Bundled upgrades", (it) => {
  it.effect(
    "leaves the directory untouched when permission is refused before opening",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError,
      FileSystem.FileSystem | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const dataDir = yield* fs.makeTempDirectoryScoped({ prefix: "private-access-" })
      const beforeOpen = Effect.fail(DatabaseFailure.make({ during: "Open" }))
      const denied = yield* Layer.build(Database.layer({ dataDir, migrations, beforeOpen })).pipe(
        Effect.scoped,
        Effect.isFailure
      )
      expect(denied).toBe(true)
      const files = yield* fs.readDirectory(dataDir)
      expect(files).toEqual([])
    })
  )

  it.effect(
    "keeps the prior version usable on failure and rejects a stale writer after the correction",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      DatabaseFailure | PlatformError.PlatformError,
      FileSystem.FileSystem | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const dataDir = yield* fs.makeTempDirectoryScoped({ prefix: "private-import-" })
      const open = (steps: ReadonlyArray<ReadonlyArray<string>>) =>
        Layer.build(Database.layer({ dataDir, migrations: steps, beforeOpen: Effect.void })).pipe(
          Effect.map(Context.get(Database))
        )
      const first = yield* open(migrations).pipe(
        Effect.flatMap((db) =>
          db
            .transaction((tx) =>
              tx
                .insert(draft)
                .values({ value: "3846" })
                .pipe(Effect.andThen(tx.insert(pending).values({ id: "saved" })))
            )
            .pipe(Effect.as(db.applied))
        ),
        Effect.scoped
      )
      expect(first).toBe(1)
      const add = "alter table pending add column delivery text not null default 'unsent'"
      const broken = yield* open([...migrations, [add, "insert into pending(id) values ('saved')"]]).pipe(
        Effect.scoped,
        Effect.flip,
        Effect.orDie
      )
      expect(broken.during).toBe("Upgrade")
      const corrected = [...migrations, [add]]
      for (const [steps, expected] of [
        [migrations, 0],
        [corrected, 1],
        [corrected, 0]
      ] as const) {
        const applied = yield* open(steps).pipe(
          Effect.flatMap((db) =>
            db
              .transaction((tx) => Effect.all([tx.select().from(draft), tx.select().from(pending)], { concurrency: 1 }))
              .pipe(
                Effect.tap(([rows, actions]) =>
                  Effect.sync(() => {
                    expect(rows).toEqual([{ value: "3846" }])
                    expect(actions).toEqual([{ id: "prior" }, { id: "saved" }])
                  })
                ),
                Effect.as(db.applied)
              )
          ),
          Effect.scoped
        )
        expect(applied).toBe(expected)
      }
      const stale = yield* open(migrations).pipe(Effect.scoped, Effect.flip, Effect.orDie)
      expect(stale.during).toBe("Upgrade")
    }),
    30_000
  )
})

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

import { PGlite } from "@electric-sql/pglite"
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
      expect(stale.during).toBe("Newer")
    }),
    30_000
  )
})

const delivery = "alter table pending add column delivery text not null default 'unsent'"
const first = migrations
const second = [...first, [delivery]]
const third = [...second, ["create table later(value text primary key)"]]
const fourth = [...third, ["create table latest(value text primary key)"]]

type Failure = DatabaseFailure | PlatformError.PlatformError
type Steps = ReadonlyArray<ReadonlyArray<string>>

/** Runs statements on the closed database without the driver, so a refusal is checked from outside it. */
const direct = ({ dataDir, statements }: { readonly dataDir: string; readonly statements: ReadonlyArray<string> }) =>
  Effect.acquireRelease(
    Effect.promise(() => PGlite.create({ dataDir })),
    (engine) => Effect.promise(() => engine.close())
  ).pipe(
    Effect.flatMap((engine) =>
      Effect.forEach(
        statements,
        (statement) => Effect.promise(() => engine.query(statement)).pipe(Effect.map(({ rows }) => rows)),
        { concurrency: 1 }
      )
    ),
    Effect.scoped
  )

/** The list of versions, the tables and the rows. */
const contents = (dataDir: string) =>
  direct({
    dataDir,
    statements: [
      "select * from effect_sql_migrations order by migration_id",
      "select tablename from pg_tables where schemaname = 'public' order by tablename",
      "select * from draft",
      "select * from pending order by id"
    ]
  })

const opened = ({ dataDir, steps }: { readonly dataDir: string; readonly steps: Steps }) =>
  Layer.build(Database.layer({ dataDir, migrations: steps, beforeOpen: Effect.void })).pipe(
    Effect.map((context) => Context.get(context, Database).applied),
    Effect.scoped
  )

const refused = (at: { readonly dataDir: string; readonly steps: Steps }) =>
  opened(at).pipe(
    Effect.flip,
    Effect.orDie,
    Effect.map((failure) => failure.during)
  )

/** A closed database on disk that holds these versions and one draft. */
const savedWith = Effect.fnUntraced(function* (
  steps: Steps
): Effect.fn.Return<string, Failure, FileSystem.FileSystem | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const dataDir = yield* fs.makeTempDirectoryScoped({ prefix: "private-cause-" })
  const applied = yield* opened({ dataDir, steps })
  expect(applied).toBe(steps.length)
  yield* direct({ dataDir, statements: ["insert into draft values ('3846')"] })
  return dataDir
})

it.layer(NodeFileSystem.layer)("Why a database did not open", (it) => {
  it.effect(
    "says Newer for a database with later versions, and the later build still opens it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
      const dataDir = yield* savedWith(second)
      const before = yield* contents(dataDir)
      expect(before).toContainEqual([{ value: "3846" }])
      const during = yield* refused({ dataDir, steps: first })
      expect(during).toBe("Newer")
      const after = yield* contents(dataDir)
      expect(after).toEqual(before)
      const applied = yield* opened({ dataDir, steps: second })
      expect(applied).toBe(0)
    }),
    30_000
  )

  it.effect(
    "says Upgrade when a statement fails, and undoes the statements before it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
      const dataDir = yield* savedWith(first)
      const before = yield* contents(dataDir)
      const during = yield* refused({
        dataDir,
        steps: [...first, [delivery, "insert into pending(id) values ('prior')"]]
      })
      expect(during).toBe("Upgrade")
      const after = yield* contents(dataDir)
      expect(after).toEqual(before)
    }),
    30_000
  )

  it.effect(
    "says Open when the engine cannot start on the files",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
      const fs = yield* FileSystem.FileSystem
      const dataDir = yield* savedWith(first)
      const before = yield* contents(dataDir)
      const control = `${dataDir}/global/pg_control`
      yield* fs.rename(control, `${dataDir}/aside`)
      const during = yield* refused({ dataDir, steps: second })
      expect(during).toBe("Open")
      yield* fs.rename(`${dataDir}/aside`, control)
      const after = yield* contents(dataDir)
      expect(after).toEqual(before)
    }),
    30_000
  )

  it.effect(
    "says Upgrade when a version is missing between others, whatever this build knows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
      const dataDir = yield* savedWith(third)
      yield* direct({ dataDir, statements: ["delete from effect_sql_migrations where migration_id = 2"] })
      const before = yield* contents(dataDir)
      for (const steps of [first, second, third, fourth]) {
        const during = yield* refused({ dataDir, steps })
        expect(during).toBe("Upgrade")
        const after = yield* contents(dataDir)
        expect(after).toEqual(before)
      }
    }),
    30_000
  )

  it.effect(
    "opens a new database, and one whose first upgrade failed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
      const fs = yield* FileSystem.FileSystem
      yield* savedWith(first)
      const dataDir = yield* fs.makeTempDirectoryScoped({ prefix: "private-new-" })
      const during = yield* refused({
        dataDir,
        steps: [["create table draft(value text primary key)", "not a statement"]]
      })
      expect(during).toBe("Upgrade")
      const applied = yield* opened({ dataDir, steps: first })
      expect(applied).toBe(1)
    }),
    30_000
  )
})

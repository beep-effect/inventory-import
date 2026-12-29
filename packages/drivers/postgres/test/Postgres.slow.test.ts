/**
 * The driver against a real PostgreSQL: a transaction is stored whole or not at all, a lost connection harms nobody
 * but the transaction that held it, and migrations are applied once.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Order from "effect/Order"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import { eq, sql } from "drizzle-orm"
import { pgTable, text } from "drizzle-orm/pg-core"

import type { Builders, PostgresOptions, PostgresShape } from "@beep/postgres/Postgres"
import { Postgres } from "@beep/postgres/Postgres"
import { PostgresFailure } from "@beep/postgres/PostgresError"
import type { TemporaryPostgresFailure } from "@beep/postgres/TemporaryPostgres"
import { temporaryCluster } from "@beep/postgres/TemporaryPostgres"

import { $I } from "../src/internal/identity.ts"

interface ClusterShape extends Effect.Success<typeof temporaryCluster> {}

class Cluster extends Context.Service<Cluster, ClusterShape>()($I.id("Cluster")) {
  static readonly layer = Layer.effect(this, temporaryCluster).pipe(Layer.provide(NodeServices.layer))
}

class Refused extends S.TaggedError<Refused, { readonly brand: unique symbol }>($I.id("Refused"))("Refused", {}) {}

const kept = pgTable("kept", { id: text().primaryKey(), body: text().notNull() })
const tables = pgTable("pg_tables", { tablename: text().notNull(), schemaname: text().notNull() })
const ours = eq(tables.schemaname, "public")
const first = [`CREATE TABLE "kept" (id text PRIMARY KEY, body text NOT NULL)`]
const second = [`ALTER TABLE "kept" ADD CONSTRAINT "kept_body_filled" CHECK (body <> '')`]

type Failure = PostgresFailure | TemporaryPostgresFailure

/** A second program on the same database has a pool of its own. */
const opened = (options: Pick<PostgresOptions, "url" | "migrations">) =>
  Effect.map(Layer.build(Postgres.layer({ ...options, ledger: "kept_migrations" })), Context.get(Postgres))

const fresh = Effect.gen(function* () {
  const cluster = yield* Cluster
  const url = yield* cluster.fresh
  const db = yield* opened({ url, migrations: [first] })
  return { url, db }
})

const write = (tx: Builders) => tx.insert(kept).values({ id: "a", body: "one" })
const rows = (db: PostgresShape) => db.transaction((tx) => tx.select().from(kept).orderBy(kept.id))
const terminated = (tx: Builders) => tx.select({ gone: sql`pg_terminate_backend(pg_backend_pid())` }).from(kept)

const lost = PostgresFailure.make({ during: "Transaction" })
const stale = PostgresFailure.make({ during: "Upgrade" })

layer(Cluster.layer, { timeout: "60 seconds" })("a PostgreSQL transaction", (it) => {
  it.effect(
    "is stored when its result arrives, where another program reads it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const { url, db } = yield* fresh
      const other = yield* opened({ url, migrations: [first] })
      const answer = yield* db.transaction((tx) => Effect.as(write(tx), "written"))
      const seen = yield* rows(other)
      expect([db.applied, other.applied]).toEqual([1, 0])
      expect([answer, seen]).toEqual(["written", [{ id: "a", body: "one" }]])
    })
  )

  it.effect(
    "runs on a database that another program upgrades, and creates nothing there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const cluster = yield* Cluster
      const url = yield* cluster.fresh
      const db = yield* Effect.map(Layer.build(Postgres.existing(url)), Context.get(Postgres))
      const before = yield* db.transaction((tx) => tx.select({ name: tables.tablename }).from(tables).where(ours))
      const owner = yield* opened({ url, migrations: [first] })
      yield* owner.transaction(write)
      const seen = yield* rows(db)
      expect([db.applied, before]).toEqual([0, []])
      expect(seen).toEqual([{ id: "a", body: "one" }])
    })
  )

  it.effect(
    "stores nothing when the program fails, and passes its failure on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const { db } = yield* fresh
      const failure = yield* db
        .transaction((tx) => Effect.andThen(write(tx), Effect.fail(Refused.make({}))))
        .pipe(Effect.result)
      const seen = yield* rows(db)
      expect(failure).toEqual(Result.fail(Refused.make({})))
      expect(seen).toEqual([])
    })
  )

  it.effect(
    "is a failure when a statement failed and the program went on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const { db } = yield* fresh
      const failure = yield* db
        .transaction((tx) => Effect.andThen(write(tx), Effect.exit(write(tx))))
        .pipe(Effect.result)
      const seen = yield* rows(db)
      expect(failure).toEqual(Result.fail(lost))
      expect(seen).toEqual([])
    })
  )

  it.effect(
    "stores nothing when it is interrupted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const { db } = yield* fresh
      const written = yield* Deferred.make<void>()
      const running = yield* db
        .transaction((tx) =>
          write(tx).pipe(Effect.andThen(Deferred.succeed(written, undefined)), Effect.andThen(Effect.never))
        )
        .pipe(Effect.forkChild)
      yield* Deferred.await(written)
      yield* Fiber.interrupt(running)
      const seen = yield* rows(db)
      expect(seen).toEqual([])
    })
  )

  it.effect(
    "fails when its connection is lost, and the next one gets another",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const { db } = yield* fresh
      yield* db.transaction(write)
      const failure = yield* db
        .transaction((tx) => Effect.andThen(tx.insert(kept).values({ id: "b", body: "two" }), terminated(tx)))
        .pipe(Effect.result)
      const seen = yield* rows(db)
      expect(failure).toEqual(Result.fail(lost))
      expect(seen).toEqual([{ id: "a", body: "one" }])
    })
  )

  it.effect(
    "is not carried into the next one when its rollback was never sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const { url, db } = yield* fresh
      const hasty = yield* opened({
        url: Redacted.make(`${Redacted.value(url)}&query_timeout=2000`),
        migrations: [first]
      })
      const taken = yield* Deferred.make<void>()
      const letGo = yield* Deferred.make<void>()
      const other = yield* db
        .transaction((tx) =>
          tx
            .insert(kept)
            .values({ id: "b", body: "other" })
            .pipe(
              Effect.andThen(Deferred.succeed(taken, undefined)),
              Effect.andThen(Deferred.await(letGo)),
              Effect.andThen(Effect.fail(Refused.make({})))
            )
        )
        .pipe(Effect.exit, Effect.forkChild)
      yield* Deferred.await(taken)
      // The second insert waits for the other program until the client gives up, and the ROLLBACK waits behind it.
      const failure = yield* hasty
        .transaction((tx) => Effect.andThen(write(tx), tx.insert(kept).values({ id: "b", body: "two" })))
        .pipe(Effect.result)
      yield* Deferred.succeed(letGo, undefined)
      yield* Fiber.join(other)
      yield* hasty.transaction((tx) => tx.insert(kept).values({ id: "c", body: "three" }))
      const seen = yield* rows(db)
      expect(failure).toEqual(Result.fail(lost))
      expect(seen).toEqual([{ id: "c", body: "three" }])
    })
  )

  it.effect(
    "says that a server cannot be reached",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const url = Redacted.make("postgres://nobody@/absent?host=/nonexistent&port=5432")
      const failure = yield* opened({ url, migrations: [] }).pipe(Effect.result)
      expect(failure).toEqual(Result.fail(PostgresFailure.make({ during: "Connect" })))
    })
  )
})

layer(Cluster.layer, { timeout: "60 seconds" })("the migrations of a PostgreSQL database", (it) => {
  it.effect(
    "are applied once when two programs start together",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const cluster = yield* Cluster
      const url = yield* cluster.fresh
      const migrations = [first, second]
      const both = yield* Effect.all([opened({ url, migrations }), opened({ url, migrations })], { concurrency: 2 })
      const applied = A.sort(A.map(both, Struct.get("applied")), Order.Number)
      expect(applied).toEqual([0, 2])
    })
  )

  it.effect(
    "go on from where the database stands, and keep its rows",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const { url, db } = yield* fresh
      yield* db.transaction(write)
      const later = yield* opened({ url, migrations: [first, second] })
      const seen = yield* rows(later)
      expect(later.applied).toBe(1)
      expect(seen).toEqual([{ id: "a", body: "one" }])
    })
  )

  it.effect(
    "refuse a database that was given another step or a later one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const { url } = yield* fresh
      const changed = yield* opened({ url, migrations: [second] }).pipe(Effect.result)
      const older = yield* opened({ url, migrations: [] }).pipe(Effect.result)
      expect([changed, older]).toEqual([Result.fail(stale), Result.fail(stale)])
    })
  )

  it.effect(
    "leave the database as it was when one of them fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Cluster | Scope.Scope> {
      const { url } = yield* fresh
      const failure = yield* opened({ url, migrations: [first, second, ["SELECT nothing"]] }).pipe(Effect.result)
      const again = yield* opened({ url, migrations: [first, second] })
      expect(failure).toEqual(Result.fail(stale))
      expect(again.applied).toBe(1)
    })
  )
})

/**
 * The copy of the inventory on a real PostgreSQL: the tests every copy must pass, and what only a database can get
 * wrong.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { and, eq, sql } from "drizzle-orm"
import type { EffectDrizzleQueryError } from "drizzle-orm/effect-core"

import type { Builders } from "@beep/postgres/Postgres"
import { Postgres } from "@beep/postgres/Postgres"
import type { PostgresFailure } from "@beep/postgres/PostgresError"

import { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import { ComparisonGenerationId } from "@inventory/catalog-contract/Comparison/values/ComparisonGenerationId.id"
import { ComparisonSourceId } from "@inventory/catalog-contract/Comparison/values/ComparisonSourceId.id"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { ScopeHead } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import { ShapeScope } from "@inventory/catalog-domain/Comparison/ShapeScope.port"
import { UnreadableItem } from "@inventory/catalog-domain/Comparison/UnreadableItem.rejection"
import { relayPass } from "@inventory/catalog-host/ComparisonCopy"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { comparisonBuild } from "../src/internal/comparisonBuild.ts"
import { comparisonRow, itemName } from "../src/internal/comparisonRow.ts"
import type { Feed } from "./support/comparisonBench.ts"
import { itemOf, northline, prairie, put } from "./support/comparisonBench.ts"
import { comparisonCopyContract } from "./support/comparisonCopyContract.ts"
import { comparisonFeedContract } from "./support/comparisonFeedContract.ts"
import { editor } from "./support/database.ts"
import { clusterStopped, feedFromD1ToPostgres, feedPostgres } from "./support/temporaryCopy.ts"

const subject = { name: "in PostgreSQL", layer: feedPostgres }

type Failure = S.SchemaError | StorageUnavailable | UnreadableItem | PostgresFailure

const generation = ComparisonGenerationId.make("20000000-0000-4000-8000-000000000001")
const source = ComparisonSourceId.make(Str.repeat("a", 32))
const start = ScopeHead.make({ organizationId: prairie, source, position: LogPosition.make(4) })

/** A full build at position 4 that holds AAA-0001, and the change to position 5 that makes it cost more. */
const beforeChange = Effect.gen(function* () {
  const copies = yield* ComparisonCopy
  const item = yield* itemOf({ sku: "AAA-0001", unitCost: "12.33" })
  const fields = yield* itemOf({ sku: "AAA-0001", unitCost: "13.45" })
  yield* copies.begin({ generation, head: start })
  yield* copies.fill({ organizationId: prairie, generation, items: [item], last: true })
  return ComparisonChange.cases.Upsert.make({
    organizationId: prairie,
    position: LogPosition.make(5),
    previousPosition: LogPosition.make(4),
    fields
  })
})

const positionOf = Effect.fnUntraced(function* (): Effect.fn.Return<
  O.Option<number>,
  StorageUnavailable,
  ComparisonCopy
> {
  const copies = yield* ComparisonCopy
  const progress = yield* copies.progress(prairie)
  return O.map(progress, ({ position }) => position)
})

/** The connections that wait for a lock another one holds, asked until there is one. */
const waiting = Effect.gen(function* () {
  const { transaction } = yield* Postgres
  return yield* transaction((tx) =>
    tx
      .select({ pid: sql<number>`pid` })
      .from(sql`pg_stat_activity`)
      .where(sql`datname = current_database() and wait_event_type = 'Lock'`)
  ).pipe(Effect.repeat({ until: A.isReadonlyArrayNonEmpty }))
})

/** Starts a transaction, and keeps what it wrote uncommitted until the gate opens. */
const heldOpen = Effect.fnUntraced(function* (
  write: (tx: Builders) => Effect.Effect<unknown, EffectDrizzleQueryError>
): Effect.fn.Return<{ readonly commit: Effect.Effect<void, PostgresFailure> }, never, Postgres> {
  const { transaction } = yield* Postgres
  const wrote = yield* Deferred.make<void>()
  const gate = yield* Deferred.make<void>()
  const running = yield* transaction((tx) =>
    write(tx).pipe(Effect.andThen(Deferred.succeed(wrote, undefined)), Effect.andThen(Deferred.await(gate)))
  ).pipe(Effect.forkDetach)
  yield* Deferred.await(wrote)
  return {
    commit: Deferred.succeed(gate, undefined).pipe(Effect.andThen(Fiber.join(running)), Effect.asVoid)
  }
})

layer(clusterStopped, { timeout: "60 seconds" })("one PostgreSQL cluster", () => {
  comparisonCopyContract(subject)
  comparisonFeedContract(subject)
  comparisonFeedContract({ name: "from D1 to PostgreSQL", layer: feedFromD1ToPostgres })

  layer(feedPostgres, { timeout: "60 seconds" })("the copy in PostgreSQL", (it) => {
    it.effect(
      "takes a change once when two relays make it at the same time",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed | Postgres> {
        const copies = yield* ComparisonCopy
        const change = yield* beforeChange
        const other = yield* heldOpen((tx) =>
          tx.update(comparisonBuild).set({ position: 5 }).where(eq(comparisonBuild.organizationId, prairie))
        )
        const late = yield* copies.apply({ generation, change }).pipe(Effect.forkChild)
        yield* waiting
        yield* other.commit
        const outcome = yield* Fiber.join(late)
        expect(outcome).toBe("AlreadyHeld")
      })
    )

    it.effect(
      "takes no items for a build another relay replaced at the same time",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed | Postgres> {
        const copies = yield* ComparisonCopy
        const item = yield* itemOf({ sku: "AAA-0001", unitCost: "12.33" })
        yield* copies.begin({ generation, head: start })
        const other = yield* heldOpen((tx) =>
          tx
            .update(comparisonBuild)
            .set({ generation: "20000000-0000-4000-8000-000000000002" })
            .where(eq(comparisonBuild.organizationId, prairie))
        )
        const late = yield* copies
          .fill({ organizationId: prairie, generation, items: [item], last: true })
          .pipe(Effect.forkChild)
        yield* waiting
        yield* other.commit
        const stored = yield* Fiber.join(late)
        expect(stored).toBe(false)
      })
    )

    it.effect(
      "holds neither the change nor its position when the connection is lost between them",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed | Postgres> {
        const copies = yield* ComparisonCopy
        const { transaction } = yield* Postgres
        const change = yield* beforeChange
        const before = yield* copies.contents(prairie)
        const other = yield* heldOpen((tx) =>
          tx
            .select()
            .from(comparisonRow)
            .where(
              and(
                eq(comparisonRow.organizationId, prairie),
                eq(comparisonRow.item, itemName({ organizationId: prairie, sku: "AAA-0001" }))
              )
            )
            .for("update")
        )
        const cut = yield* copies.apply({ generation, change }).pipe(Effect.result, Effect.forkChild)
        const blocked = yield* waiting
        yield* transaction((tx) =>
          tx
            .select({ gone: sql`pg_terminate_backend(pid)` })
            .from(sql`pg_stat_activity`)
            .where(sql`pid = ${blocked[0]?.pid}`)
        )
        const failure = yield* Fiber.join(cut)
        yield* other.commit
        const after = yield* copies.contents(prairie)
        const again = yield* copies.apply({ generation, change })
        const position = yield* positionOf()
        expect(failure).toEqual(Result.fail(StorageUnavailable.make({ during: "Write" })))
        expect(after).toEqual(before)
        expect([again, position]).toEqual(["Applied", O.some(5)])
      })
    )

    it.effect(
      "lets nobody read a first build that holds items and was not published",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed | Postgres> {
        const scopes = yield* ShapeScope
        yield* beforeChange
        const { transaction } = yield* Postgres
        const rows = yield* transaction((tx) => tx.select().from(comparisonRow))
        const scope = yield* scopes.of(editor)
        expect(A.length(rows)).toBe(1)
        expect(scope).toEqual(O.none())
      })
    )

    it.effect(
      "is not called readable when a stored item is not an item, or another than its name says",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed | Postgres> {
        const copies = yield* ComparisonCopy
        const { transaction } = yield* Postgres
        yield* beforeChange
        const spoiled = (set: { readonly item?: string; readonly body?: string }) =>
          transaction((tx) => tx.update(comparisonRow).set(set).where(eq(comparisonRow.organizationId, prairie))).pipe(
            Effect.andThen(copies.contents(prairie)),
            Effect.result
          )
        const renamed = yield* spoiled({ item: itemName({ organizationId: prairie, sku: "AAA-0009" }) })
        const broken = yield* spoiled({ item: itemName({ organizationId: prairie, sku: "AAA-0001" }), body: "{" })
        const unreadable = Result.fail(UnreadableItem.make({}))
        expect([renamed, broken]).toEqual([unreadable, unreadable])
      })
    )

    it.effect(
      "leaves no row of an organization it dropped, and every row of the other",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Feed | Postgres> {
        const copies = yield* ComparisonCopy
        const { transaction } = yield* Postgres
        yield* put({ organizationId: prairie, sku: "AAA-0001", unitCost: "1" })
        yield* put({ organizationId: northline, sku: "AAA-0001", unitCost: "1" })
        yield* relayPass()
        yield* copies.begin({ generation, head: start })
        yield* copies.drop(prairie)
        const rows = yield* transaction((tx) => tx.select().from(comparisonRow))
        const builds = yield* transaction((tx) => tx.select().from(comparisonBuild))
        expect(A.map(rows, Struct.get("organizationId"))).toEqual([northline, northline])
        expect(A.map(builds, Struct.get("organizationId"))).toEqual([northline])
      })
    )
  })
})

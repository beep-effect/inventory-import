/**
 * What holds without a database: building the Drizzle layer reads nothing of its client (the model Worker's client
 * is opened once per execution), the reader of a refused check names only a check of our form and keeps nothing else
 * of D1's message, a check of our form makes the driver die with `D1CheckRefused` while every other SQL failure stays
 * a `D1Error`, and a `Date` given to a `date` column is written as the ISO text the column stores.
 *
 * @packageDocumentation
 */

import * as D1Client from "@effect/sql-d1/D1Client"
import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as Statement from "effect/sql/Statement"

import { inArray, sql } from "drizzle-orm"

import { CheckParts, refusedCheck } from "@beep/d1/D1Check"
import { D1CheckRefused, D1Error, D1TooManyValues, DrizzleAnswerRefused } from "@beep/d1/D1Error"
import type { DrizzleBuilders, DrizzleBuilt, DrizzleReads, DrizzleShape } from "@beep/d1/Drizzle"
import { Drizzle } from "@beep/d1/Drizzle"

import { checked } from "./fixtures/Checked.ts"

/** D1's message, as local workerd gives it, for a check named `name`. */
const refusedBy = (name: string): string =>
  `D1_ERROR: CHECK constraint failed: ${name}: SQLITE_CONSTRAINT (extended: SQLITE_CONSTRAINT_CHECK)`

/** A failure as effect-d1 hands one to the driver: a `SqlError`, its `reason`, and the error D1 threw. */
const asSqlError = (message: string) => ({
  message: "Failed to execute batch",
  reason: { operation: "execute", cause: { message } }
})

/** A failure as the driver holds one: `D1Error`, then `SqlError`, its `reason`, and the error D1 threw. */
const asD1Error = (message: string): D1Error =>
  D1Error.make({ stage: "Execute", statement: 0, cause: asSqlError(message) })

/** The defects and the failures a Cause holds, in order. */
const reasonsOf = <E>(cause: Cause.Cause<E>) => ({
  defects: A.map(A.filter(cause.reasons, Cause.isDieReason), (reason) => reason.defect),
  failures: A.map(A.filter(cause.reasons, Cause.isFailReason), (reason) => reason.error)
})

/** A D1Client that counts every read of it and answers none: `Object.create(null)` has no members of its own. */
const countingClient = (reads: MutableHashSet.MutableHashSet<string | symbol>) =>
  new Proxy(Object.create(null), {
    get: (_target, key) => {
      MutableHashSet.add(reads, key)
      return undefined
    }
  })

/** What `prepare` answers for a query built on a client that counts its reads: the failure, if it fails. */
const refusalOf = Effect.fnUntraced(function* ({
  reads,
  build
}: {
  readonly reads: MutableHashSet.MutableHashSet<string | symbol>
  readonly build: (db: DrizzleBuilders) => DrizzleBuilt
}): Effect.fn.Return<D1Error, Statement.Statement<unknown>, Scope.Scope> {
  const built = yield* Layer.build(
    Drizzle.layer.pipe(Layer.provide(reads.pipe(countingClient, Layer.succeed(D1Client.D1Client))))
  )
  return yield* Context.get(built, Drizzle).prepare(build).pipe(Effect.flip)
})

describe("Drizzle without a database", () => {
  it("hands out no write, raw run, transaction or relational query outside a statement's build", () => {
    expectTypeOf<DrizzleShape>().not.toHaveProperty("insert")
    expectTypeOf<DrizzleShape>().not.toHaveProperty("transaction")
    expectTypeOf<DrizzleReads>().not.toHaveProperty("insert")
    expectTypeOf<DrizzleReads>().not.toHaveProperty("update")
    expectTypeOf<DrizzleReads>().not.toHaveProperty("delete")
    expectTypeOf<DrizzleReads>().not.toHaveProperty("run")
    expectTypeOf<DrizzleReads>().not.toHaveProperty("all")
    expectTypeOf<DrizzleReads>().not.toHaveProperty("transaction")
    expectTypeOf<DrizzleReads>().not.toHaveProperty("query")
    expectTypeOf<ReturnType<DrizzleReads["with"]>>().not.toHaveProperty("insert")
    expectTypeOf<DrizzleBuilders>().not.toHaveProperty("run")
    expectTypeOf<DrizzleBuilders>().not.toHaveProperty("transaction")
    expectTypeOf<DrizzleBuilders>().not.toHaveProperty("query")
    expectTypeOf<DrizzleBuilders>().toHaveProperty("insert")
  })

  it.effect(
    "refuses an aliased or computed answer at encode, before it reads anything of the client",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Statement.Statement<unknown>, Scope.Scope> {
      const reads = MutableHashSet.empty<string | symbol>()
      const aliased = yield* refusalOf({
        reads,
        build: (db) => db.insert(checked).values({ id: "x", body: "b" }).returning({ itemId: checked.id })
      })
      expect(aliased).toMatchObject({ stage: "Encode", cause: DrizzleAnswerRefused.make({ field: "itemId" }) })
      const computed = yield* refusalOf({
        reads,
        build: (db) => db.delete(checked).returning({ id: checked.id, twice: sql<number>`${checked.count} * 2` })
      })
      expect(computed).toMatchObject({ stage: "Encode", cause: DrizzleAnswerRefused.make({ field: "twice" }) })
      const twice = yield* refusalOf({
        reads,
        build: (db) => db.select({ a: checked.id, id: checked.id }).from(checked)
      })
      expect(twice).toMatchObject({ stage: "Encode", cause: DrizzleAnswerRefused.make({ field: "a" }) })
      const renamed = yield* refusalOf({
        reads,
        build: (db) => db.select({ total: sql<number>`count(*)`.as("n") }).from(checked)
      })
      expect(renamed).toMatchObject({ stage: "Encode", cause: DrizzleAnswerRefused.make({ field: "total" }) })
      expect(MutableHashSet.size(reads)).toBe(0)
    })
  )

  it.effect(
    "refuses more than 100 bound values at encode, before it reads anything of the client",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Statement.Statement<unknown>, Scope.Scope> {
      const reads = MutableHashSet.empty<string | symbol>()
      const ids = A.makeBy(101, (index) => `id-${index}`)
      const tooMany = yield* refusalOf({ reads, build: (db) => db.delete(checked).where(inArray(checked.id, ids)) })
      expect(tooMany).toMatchObject({ stage: "Encode", cause: D1TooManyValues.make({ values: 101, limit: 100 }) })
      expect(MutableHashSet.size(reads)).toBe(0)
    })
  )

  it.effect(
    "builds its layer, and a query's SQL, without reading anything of the client",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const reads = MutableHashSet.empty<string | symbol>()
      const built = yield* Layer.build(
        Drizzle.layer.pipe(Layer.provide(reads.pipe(countingClient, Layer.succeed(D1Client.D1Client))))
      )
      const db = Context.get(built, Drizzle)
      const query = db.reads.select().from(checked).toSQL()
      expect(query.sql).toBe('select "id", "body", "count", "at", "lastAt" from "checked"')
      expect(MutableHashSet.size(reads)).toBe(0)
    })
  )

  it.each([
    ["a named check", refusedBy("note_body_nonempty"), { table: "note", column: "body", rule: "nonempty" }],
    [
      "a type guard",
      refusedBy("item_quantityOnHand_count"),
      { table: "item", column: "quantityOnHand", rule: "count" }
    ],
    [
      "a name at the end of the message",
      "CHECK constraint failed: item_uom_known",
      { table: "item", column: "uom", rule: "known" }
    ]
  ] as const)("reads %s from D1's message", (_case, message, parts) => {
    expect(refusedCheck(asD1Error(message))).toEqual(O.some(CheckParts.make(parts)))
  })

  it.each([
    ["an unnamed check", refusedBy('length("id") < 40')],
    ["a name of two parts", refusedBy("note_body")],
    ["a name of four parts", refusedBy("item_uom_known_check")],
    ["a primary key", "D1_ERROR: UNIQUE constraint failed: note.id: SQLITE_CONSTRAINT"],
    ["a foreign key", "D1_ERROR: FOREIGN KEY constraint failed: SQLITE_CONSTRAINT"],
    ["an outage", "D1_ERROR: Network connection lost."]
  ])("names no check for %s", (_case, message) => {
    expect(refusedCheck(asD1Error(message))).toEqual(O.none())
  })

  it.effect(
    "dies with D1CheckRefused naming the table and the check when D1 names one of ours, and keeps nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const cause = yield* D1CheckRefused.orExecution(asSqlError(refusedBy("item_quantityOnHand_count"))).pipe(
        Effect.sandbox,
        Effect.flip
      )
      const refused = D1CheckRefused.make({
        table: "item",
        check: CheckParts.make({ table: "item", column: "quantityOnHand", rule: "count" })
      })
      expect(reasonsOf(cause)).toEqual({ defects: [refused], failures: [] })
      expect(refused.message).toBe("D1 refused a write by the check item_quantityOnHand_count on item")
      const encoded = yield* S.encodeEffect(D1CheckRefused)(refused)
      expect(encoded.check).toBe("item_quantityOnHand_count")
      expect(encoded.table).toBe("item")
    })
  )

  it.effect.each<readonly [string, string]>([
    ["an unnamed check", refusedBy('length("id") < 40')],
    ["a name of another form", refusedBy("item_uom_known_check")],
    ["a primary key", "D1_ERROR: UNIQUE constraint failed: note.id: SQLITE_CONSTRAINT"],
    ["a NOT NULL column", "D1_ERROR: NOT NULL constraint failed: note.body: SQLITE_CONSTRAINT"],
    ["a foreign key", "D1_ERROR: FOREIGN KEY constraint failed: SQLITE_CONSTRAINT"],
    ["an outage", "D1_ERROR: Network connection lost."]
  ])(
    "stays a D1Error at execute for %s",
    Effect.fnUntraced(function* ([, message]): Effect.fn.Return<void> {
      const failure = asSqlError(message)
      const cause = yield* D1CheckRefused.orExecution(failure).pipe(Effect.sandbox, Effect.flip)
      expect(reasonsOf(cause)).toEqual({ defects: [], failures: [D1Error.atExecution(failure)] })
    })
  )

  it("reads a check from a Cause, as effect-d1's EffectDrizzleQueryError holds one", () => {
    const failure = {
      message: "Failed query: insert into ...",
      cause: Cause.fail(asD1Error(refusedBy("note_body_nonempty")))
    }
    expect(refusedCheck(failure)).toEqual(O.some(CheckParts.make({ table: "note", column: "body", rule: "nonempty" })))
    expect(refusedCheck(Cause.die({ message: refusedBy("item_uom_known") }))).toEqual(
      O.some(CheckParts.make({ table: "item", column: "uom", rule: "known" }))
    )
  })

  it("stops on a chain of causes that leads back to itself", () => {
    const looping = {
      message: "no check here",
      get cause(): unknown {
        return looping
      }
    }
    expect(refusedCheck(looping)).toEqual(O.none())
  })

  it("writes a Date given to a date column as the ISO text it stores, and a text as itself", () => {
    // Better Auth's adapter hands the column a Date, untyped; Reflect.apply stands in for that call.
    const fromDate: unknown = Reflect.apply(checked.at.mapToDriverValue, checked.at, [
      DateTime.toDate(DateTime.makeUnsafe("2026-12-03T10:00:00.123Z"))
    ])
    expect(fromDate).toBe("2026-12-03T10:00:00.123Z")
    expect(checked.at.mapToDriverValue("2026-12-03T10:00:00.123Z")).toBe("2026-12-03T10:00:00.123Z")
    expect(checked.at.getSQLType()).toBe("date")
    expect(checked.lastAt.getSQLType()).toBe("bigint")
    expect(checked.lastAt.mapToDriverValue(1764756000123)).toBe(1764756000123)
  })
})

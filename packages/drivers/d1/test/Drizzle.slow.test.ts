/**
 * The Drizzle service on a real D1 (local workerd): a write built with Drizzle runs as a statement of our own batch,
 * beside a hand-written one, and the two land together or not at all; a read built with Drizzle decodes through the
 * row schema; a write refused by a named check dies with `D1CheckRefused` naming the table and the check, from
 * `D1.run` and `D1.batch` alike, and nothing of its batch lands and no bound value is kept, while an unnamed check, a
 * primary key and a NOT NULL column stay a `D1Error`; a
 * builder that throws sends nothing; a RETURNING answers columns under their stored names, an expression answers under its own `.as`, and
 * an alias is refused before anything is sent; more than 100 bound values are refused before sending, as workerd refuses them; and Better Auth's `date` and `bigint` columns store what its row schema encodes.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, gte, inArray, like, lt, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"

import { D1, D1Binding, NoRows } from "@beep/d1/D1"
import { CheckParts, refusedCheck } from "@beep/d1/D1Check"
import { D1CheckRefused, D1Error, D1TooManyValues, DrizzleAnswerRefused } from "@beep/d1/D1Error"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"

import { Checked, CheckedInput, checked } from "./fixtures/Checked.ts"

const Database = D1Test.layer(
  D1TestOptions.make({ migrations: new URL("./fixtures/checked migrations", import.meta.url) })
)

/**
 * The statements every test uses: a write built with Drizzle, the same write by hand, an update Drizzle cannot build,
 * and a read built with Drizzle of the rows whose id starts with a test's own prefix (the tests share one database).
 */
const statements = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  const built = yield* Drizzle.statement({
    Request: CheckedInput,
    Result: NoRows,
    build: ({ request, db }) => db.insert(checked).values(request)
  })
  const byHand = D1.statement({
    Request: CheckedInput,
    Result: NoRows,
    execute: (row) => sql`INSERT INTO checked (id, body, count) VALUES (${row.id}, ${row.body}, ${row.count})`
  })
  const setNothing = yield* Drizzle.statement({
    Request: S.Void,
    Result: NoRows,
    build: ({ db }) => db.update(checked).set({})
  })
  const read = SqlSchema.findAll({
    Request: S.String,
    Result: Checked,
    execute: (prefix) =>
      Drizzle.query((db) =>
        db
          .select()
          .from(checked)
          .where(like(checked.id, `${prefix}%`))
          .orderBy(checked.id)
      )
  })
  return { built, byHand, setNothing, read }
})

/** A row whose text and count the table accepts. */
const accepted = (id: string): CheckedInput => CheckedInput.make({ id, body: "a note", count: 0 })

/** The defect a write refused by the check `name` of `checked` dies with. */
const refusedBy = (parts: Omit<CheckParts.Encoded, "table">): D1CheckRefused =>
  D1CheckRefused.make({ table: "checked", check: CheckParts.make({ table: "checked", ...parts }) })

/** What an Effect that must not succeed ended with: its Cause. A success fails the test with what it answered. */
const causeOf = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<Cause.Cause<E>, A, R> =>
  effect.pipe(Effect.sandbox, Effect.flip)

/** The defects and the failures a Cause holds, in order. */
const reasonsOf = <E>(cause: Cause.Cause<E>) => ({
  defects: A.map(A.filter(cause.reasons, Cause.isDieReason), (reason) => reason.defect),
  failures: A.map(A.filter(cause.reasons, Cause.isFailReason), (reason) => reason.error)
})

/** A value no message may carry: what a test binds to the column a check refuses. */
const secret = "secret-value-7731"

layer(Database)("Drizzle on D1", (it) => {
  it.effect(
    "writes a Drizzle-built insert through D1.run and reads it back with Drizzle, decoded by its row schema",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError,
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const { built, read } = yield* statements
      const answer = yield* d1.run(built(CheckedInput.make({ id: "read-one", body: "First", count: 3 })))
      expect(answer).toEqual([])
      const rows = yield* read("read-")
      expect(rows).toEqual([Checked.make({ id: "read-one", body: "First", count: 3, at: O.none(), lastAt: O.none() })])
    })
  )

  it.effect(
    "commits a Drizzle-built and a hand-written statement together in one batch, either first",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError,
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const { built, byHand, read } = yield* statements
      const answers = yield* d1.batch([built(accepted("mixed-a1")), byHand(accepted("mixed-a2"))])
      expect(answers).toEqual([[], []])
      yield* d1.batch([byHand(accepted("mixed-b1")), built(accepted("mixed-b2"))])
      const rows = yield* read("mixed-")
      expect(A.map(rows, (row) => row.id)).toEqual(["mixed-a1", "mixed-a2", "mixed-b1", "mixed-b2"])
    })
  )

  it.effect(
    "writes neither statement of a batch whichever of the two fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError | readonly [NoRows, NoRows],
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const { built, byHand, read } = yield* statements
      yield* d1.run(byHand(accepted("apart-taken")))
      // The hand-written statement fails on the primary key, after the Drizzle-built one.
      const second = yield* d1.batch([built(accepted("apart-one")), byHand(accepted("apart-taken"))]).pipe(Effect.flip)
      assertTrue(S.is(D1Error)(second))
      expect(second).toMatchObject({ stage: "Execute" })
      // The Drizzle-built statement is refused by a named check, after the hand-written one: the batch dies.
      const first = yield* causeOf(
        d1.batch([byHand(accepted("apart-two")), built(CheckedInput.make({ id: "apart-three", body: "", count: 0 }))])
      )
      expect(reasonsOf(first)).toEqual({ defects: [refusedBy({ column: "body", rule: "nonempty" })], failures: [] })
      const rows = yield* read("apart-")
      expect(A.map(rows, (row) => row.id)).toEqual(["apart-taken"])
    })
  )

  it.effect(
    "dies with D1CheckRefused naming the table and the check, from D1.run and D1.batch, Drizzle-built and hand-written, with no bound value",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError | NoRows | readonly [NoRows, NoRows],
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const { built, byHand, read } = yield* statements
      const empty = (id: string): CheckedInput => CheckedInput.make({ id, body: "", count: 0 })
      // The type guard: 2.5 is a number, and not an integer.
      const fraction = (id: string): CheckedInput => CheckedInput.make({ id, body: secret, count: 2.5 })
      // A Drizzle-built and a hand-written statement refused in a batch, then each alone.
      const causes = yield* Effect.all(
        [
          causeOf(d1.batch([byHand(accepted("named-one")), built(empty(secret))])),
          causeOf(d1.batch([built(accepted("named-two")), byHand(empty(secret))])),
          causeOf(d1.run(built(fraction("named-three")))),
          causeOf(d1.run(byHand(fraction("named-four"))))
        ],
        { concurrency: 1 }
      )
      const checks = [
        refusedBy({ column: "body", rule: "nonempty" }),
        refusedBy({ column: "body", rule: "nonempty" }),
        refusedBy({ column: "count", rule: "count" }),
        refusedBy({ column: "count", rule: "count" })
      ]
      expect(A.map(causes, reasonsOf)).toEqual(A.map(checks, (check) => ({ defects: [check], failures: [] })))
      A.forEach(causes, (cause) => {
        expect(Cause.pretty(cause)).not.toContain(secret)
        expect(Cause.pretty(cause)).not.toContain("2.5")
      })
      const left = yield* read("named-")
      expect(left).toEqual([])
    })
  )

  it.effect(
    "names no check for an unnamed one, a primary key or a NOT NULL column: those stay a D1Error at execute",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError | NoRows | readonly [NoRows, NoRows],
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const sql = yield* SqlClient.SqlClient
      const { built, read } = yield* statements
      const unnamed = yield* d1.run(built(accepted(`unnamed-${Str.repeat(40)("x")}`))).pipe(Effect.flip)
      expect(unnamed).toMatchObject({ stage: "Execute" })
      expect(Cause.pretty(Cause.fail(unnamed))).toContain("CHECK constraint failed")
      expect(refusedCheck(unnamed)).toEqual(O.none())
      yield* d1.run(built(accepted("unnamed-key")))
      const key = yield* d1.run(built(accepted("unnamed-key"))).pipe(Effect.flip)
      expect(Cause.pretty(Cause.fail(key))).toContain("UNIQUE constraint failed")
      expect(refusedCheck(key)).toEqual(O.none())
      const noBody = D1.statement({
        Request: S.String,
        Result: NoRows,
        execute: (id) => sql`INSERT INTO checked (id, body) VALUES (${id}, NULL)`
      })
      const missing = yield* d1.batch([built(accepted("unnamed-first")), noBody("unnamed-null")]).pipe(Effect.flip)
      expect(missing).toMatchObject({ stage: "Execute" })
      expect(Cause.pretty(Cause.fail(missing))).toContain("NOT NULL constraint failed")
      const kept = yield* read("unnamed-")
      expect(A.map(kept, (row) => row.id)).toEqual(["unnamed-key"])
    })
  )

  it.effect(
    "fails at encode, sending nothing, when the builder throws",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError | NoRows | readonly [NoRows, NoRows],
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const { built, setNothing, read } = yield* statements
      const alone = yield* d1.run(setNothing(undefined)).pipe(Effect.flip)
      assertTrue(S.is(D1Error)(alone))
      expect(alone).toMatchObject({ stage: "Encode", statement: 0 })
      const inBatch = yield* d1.batch([built(accepted("throws-one")), setNothing(undefined)]).pipe(Effect.flip)
      assertTrue(S.is(D1Error)(inBatch))
      expect(inBatch).toMatchObject({ stage: "Encode", statement: 1 })
      const left = yield* read("throws-")
      expect(left).toEqual([])
    })
  )

  it.effect(
    "answers a RETURNING under the stored column names, and refuses an alias before anything is written",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | D1Error
      | S.SchemaError
      | SqlError.SqlError
      | ReadonlyArray<{ readonly itemId: string }>
      | readonly [NoRows, ReadonlyArray<{ readonly itemId: string }>],
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const { built, read } = yield* statements
      const named = yield* Drizzle.statement({
        Request: CheckedInput,
        Result: S.Array(
          S.Struct({
            id: S.String.pipe(S.annotateKey({ description: "The key written" })),
            count: S.Finite.pipe(S.annotateKey({ description: "The count stored" }))
          })
        ),
        build: ({ request, db }) =>
          db.insert(checked).values(request).returning({ id: checked.id, count: checked.count })
      })
      const whole = yield* Drizzle.statement({
        Request: CheckedInput,
        Result: S.Array(Checked),
        build: ({ request, db }) => db.insert(checked).values(request).returning()
      })
      const aliased = yield* Drizzle.statement({
        Request: CheckedInput,
        Result: S.Array(S.Struct({ itemId: S.String.pipe(S.annotateKey({ description: "The key, aliased" })) })),
        build: ({ request, db }) => db.insert(checked).values(request).returning({ itemId: checked.id })
      })
      const one = yield* d1.run(named(CheckedInput.make({ id: "returning-one", body: "One", count: 4 })))
      expect(one).toEqual([{ id: "returning-one", count: 4 }])
      const two = yield* d1.run(whole(accepted("returning-two")))
      expect(two).toEqual([
        Checked.make({ id: "returning-two", body: "a note", count: 0, at: O.none(), lastAt: O.none() })
      ])
      const alone = yield* d1.run(aliased(accepted("returning-three"))).pipe(Effect.flip)
      assertTrue(S.is(D1Error)(alone))
      expect(alone).toMatchObject({ stage: "Encode", cause: DrizzleAnswerRefused.make({ field: "itemId" }) })
      const inBatch = yield* d1
        .batch([built(accepted("returning-four")), aliased(accepted("returning-five"))])
        .pipe(Effect.flip)
      expect(inBatch).toMatchObject({ stage: "Encode", statement: 1 })
      const rows = yield* read("returning-")
      expect(A.map(rows, (row) => row.id)).toEqual(["returning-one", "returning-two"])
      const counted = yield* Drizzle.statement({
        Request: S.String,
        Result: S.Array(S.Struct({ n: S.Finite.pipe(S.annotateKey({ description: "The rows counted" })) })),
        build: ({ request, db }) =>
          db
            .select({ n: sql<number>`count(*)`.as("n") })
            .from(checked)
            .where(like(checked.id, `${request}%`))
      })
      const [count] = yield* d1.batch([counted("returning-")])
      expect(count).toEqual([{ n: 2 }])
    })
  )

  it.effect(
    "binds 100 values, and refuses 101 before sending them, where workerd refuses them too",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | D1Error
      | S.SchemaError
      | SqlError.SqlError
      | NoRows
      | ReadonlyArray<{ readonly id: string }>
      | ReadonlyArray<Checked>
      | readonly [NoRows, NoRows],
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const sql = yield* SqlClient.SqlClient
      const { built, read } = yield* statements
      const ids = (count: number): ReadonlyArray<string> => A.makeBy(count, (index) => `many-${index}`)
      const remove = yield* Drizzle.statement({
        Request: S.Array(S.String),
        Result: NoRows,
        build: ({ request, db }) => db.delete(checked).where(inArray(checked.id, [...request]))
      })
      const byHand = D1.statement({
        Request: S.Array(S.String),
        Result: S.Array(S.Struct({ id: S.String.pipe(S.annotateKey({ description: "A key found" })) })),
        execute: (keys) => sql`SELECT id FROM checked WHERE ${sql.in("id", keys)}`
      })
      yield* d1.batch([built(accepted("many-0")), built(accepted("many-99"))])
      const found = yield* d1.run(byHand(ids(100)))
      expect(found).toHaveLength(2)
      yield* d1.run(remove(ids(100)))
      const removed = yield* read("many-")
      expect(removed).toEqual([])
      // Workerd refuses a 101st value itself, as an unnamed failure at execute.
      const workerd = yield* d1.run(byHand(ids(101))).pipe(Effect.flip)
      expect(workerd).toMatchObject({ stage: "Execute" })
      expect(Cause.pretty(Cause.fail(workerd))).toContain("too many SQL variables")
      // The bridge refuses it first, by name, and nothing of the batch is sent.
      const bridged = yield* d1.batch([built(accepted("many-kept")), remove(ids(101))]).pipe(Effect.flip)
      expect(bridged).toMatchObject({
        stage: "Encode",
        statement: 1,
        cause: D1TooManyValues.make({ values: 101, limit: 100 })
      })
      const read101 = yield* Drizzle.query((db) =>
        db
          .select()
          .from(checked)
          .where(inArray(checked.id, [...ids(101)]))
      ).pipe(Effect.flip)
      expect(read101).toMatchObject({ stage: "Encode", cause: D1TooManyValues.make({ values: 101, limit: 100 }) })
      const left = yield* read("many-")
      expect(left).toEqual([])
    })
  )

  it.effect(
    "stores a date column as ISO text and a bigint column as an integer, through a plain drizzle-orm/d1 instance",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError,
      D1Binding | Drizzle | SqlClient.SqlClient
    > {
      const binding = yield* D1Binding
      const plain = drizzle(binding)
      const sql = yield* SqlClient.SqlClient
      const { read } = yield* statements
      const morning = "2026-12-03T10:00:00.000Z"
      const evening = "2026-12-03T18:00:00.000Z"
      yield* Effect.tryPromise({
        try: () =>
          plain.insert(checked).values([
            { id: "dated-morning", body: "morning", at: morning, lastAt: 1764756000123 },
            { id: "dated-evening", body: "evening", at: evening, lastAt: 1764784800000 }
          ]),
        catch: D1Error.atExecution
      })
      const storedAs = SqlSchema.findAll({
        Request: S.String,
        Result: S.Struct({
          at: S.String.pipe(S.annotateKey({ description: "The date column as stored" })),
          atType: S.String.pipe(S.annotateKey({ description: "SQLite's type of the stored date" })),
          lastAt: S.Finite.pipe(S.annotateKey({ description: "The bigint column as stored" })),
          lastAtType: S.String.pipe(S.annotateKey({ description: "SQLite's type of the stored bigint" }))
        }),
        execute: (id) =>
          sql`SELECT at, typeof(at) AS atType, lastAt, typeof(lastAt) AS lastAtType FROM checked WHERE id = ${id}`
      })
      const stored = yield* storedAs("dated-morning")
      expect(stored).toEqual([{ at: morning, atType: "text", lastAt: 1764756000123, lastAtType: "integer" }])
      const rows = yield* read("dated-")
      expect(A.map(rows, (row) => [row.id, O.map(row.at, DateTime.formatIso), row.lastAt])).toEqual([
        ["dated-evening", O.some(evening), O.some(1764784800000)],
        ["dated-morning", O.some(morning), O.some(1764756000123)]
      ])
      // A `where` on the date column compares the ISO text, as the stored text sorts.
      const midday = yield* Effect.tryPromise({
        try: () =>
          plain
            .select({ id: checked.id })
            .from(checked)
            .where(
              and(like(checked.id, "dated-%"), gte(checked.at, "2026-12-03T12:00:00.000Z"), lt(checked.lastAt, 2e12))
            ),
        catch: D1Error.atExecution
      })
      expect(midday).toEqual([{ id: "dated-evening" }])
    })
  )
})

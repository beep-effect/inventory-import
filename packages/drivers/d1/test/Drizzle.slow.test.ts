/**
 * The Drizzle service on a real D1 (local workerd): a write built with Drizzle runs as a statement of our own batch,
 * beside a hand-written one, and the two land together or not at all; a read built with Drizzle decodes through the
 * row schema; a refused check names itself in D1's message, which `refusedCheck` reads without any bound value; a
 * builder that throws sends nothing; and Better Auth's `date` and `bigint` columns store what its row schema encodes.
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

import { and, gte, like, lt } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"

import { D1, D1Binding, NoRows } from "@beep/d1/D1"
import { CheckParts, refusedCheck } from "@beep/d1/D1Check"
import { D1Error } from "@beep/d1/D1Error"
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

/** The parts of a check's name, as `refusedCheck` answers them. */
const named = (parts: CheckParts.Encoded): O.Option<CheckParts> => O.some(CheckParts.make(parts))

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
      expect(second).toMatchObject({ stage: "execute" })
      // The Drizzle-built statement fails on a check, after the hand-written one.
      const first = yield* d1
        .batch([byHand(accepted("apart-two")), built(CheckedInput.make({ id: "apart-three", body: "", count: 0 }))])
        .pipe(Effect.flip)
      assertTrue(S.is(D1Error)(first))
      expect(first).toMatchObject({ stage: "execute" })
      const rows = yield* read("apart-")
      expect(A.map(rows, (row) => row.id)).toEqual(["apart-taken"])
    })
  )

  it.effect(
    "reads the name of a refused check from D1's message, in a batch and alone, and no bound value",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError | NoRows | readonly [NoRows, NoRows],
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const { built, byHand, read } = yield* statements
      const inBatch = yield* d1
        .batch([byHand(accepted("named-one")), built(CheckedInput.make({ id: secret, body: "", count: 0 }))])
        .pipe(Effect.flip)
      expect(inBatch).toMatchObject({ stage: "execute" })
      expect(refusedCheck(inBatch)).toEqual(named({ table: "checked", column: "body", rule: "nonempty" }))
      expect(Cause.pretty(Cause.fail(inBatch))).not.toContain(secret)
      const alone = yield* d1
        .run(built(CheckedInput.make({ id: "named-two", body: secret, count: 2.5 })))
        .pipe(Effect.flip)
      expect(alone).toMatchObject({ stage: "execute" })
      // The type guard: 2.5 is a number, and not an integer.
      expect(refusedCheck(alone)).toEqual(named({ table: "checked", column: "count", rule: "count" }))
      expect(Cause.pretty(Cause.fail(alone))).not.toContain(secret)
      expect(Cause.pretty(Cause.fail(alone))).not.toContain("2.5")
      const left = yield* read("named-")
      expect(left).toEqual([])
    })
  )

  it.effect(
    "names no check for an unnamed one or a primary key: those stay a D1Error at execute",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | S.SchemaError | SqlError.SqlError | NoRows,
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const d1 = yield* D1
      const { built, read } = yield* statements
      const unnamed = yield* d1.run(built(accepted(`unnamed-${Str.repeat(40)("x")}`))).pipe(Effect.flip)
      expect(unnamed).toMatchObject({ stage: "execute" })
      expect(Cause.pretty(Cause.fail(unnamed))).toContain("CHECK constraint failed")
      expect(refusedCheck(unnamed)).toEqual(O.none())
      yield* d1.run(built(accepted("unnamed-key")))
      const key = yield* d1.run(built(accepted("unnamed-key"))).pipe(Effect.flip)
      expect(Cause.pretty(Cause.fail(key))).toContain("UNIQUE constraint failed")
      expect(refusedCheck(key)).toEqual(O.none())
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
      expect(alone).toMatchObject({ stage: "encode", statement: 0 })
      const inBatch = yield* d1.batch([built(accepted("throws-one")), setNothing(undefined)]).pipe(Effect.flip)
      assertTrue(S.is(D1Error)(inBatch))
      expect(inBatch).toMatchObject({ stage: "encode", statement: 1 })
      const left = yield* read("throws-")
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

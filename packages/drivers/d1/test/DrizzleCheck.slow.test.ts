/**
 * The check helper on a real D1 (local workerd): each fixture table is made with the `CREATE TABLE` drizzle-kit would
 * write for its helper-built checks, and for each helper a property writes generated values through `D1.run`. The
 * check takes every value its source schema accepts, and refuses the values it refuses, each refusal dying as
 * `D1CheckRefused` with the name the helper wrote; where the check says less than its schema (a length beyond ASCII,
 * an instant's form, a whole number beyond JavaScript's safe integers) the property says which way, or leaves the edge
 * to a test of its own. A literal with a quote in it, one written to break out of its quotes, a column named by a word
 * of SQL and one with a double quote in its name are written and read as themselves.
 *
 * The tables are made once, with the database, and each write is one `INSERT` and one `DELETE`, each tried again on a
 * failure of the transport: a local workerd held up by a loaded machine drops a statement ("fetch failed", "other side
 * closed", "ECONNRESET"), and a statement of the test's own that failed once was read as a counterexample at whatever
 * value was being written.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SqlClient from "effect/sql/SqlClient"
import type * as SqlError from "effect/sql/SqlError"
import * as SqlSchema from "effect/sql/SqlSchema"

import { D1, NoRows } from "@beep/d1/D1"
import { CheckParts } from "@beep/d1/D1Check"
import type { D1Error } from "@beep/d1/D1Error"
import { D1CheckRefused } from "@beep/d1/D1Error"
import { D1Instant } from "@beep/d1/D1Instant"
import { D1Test, D1TestOptions } from "@beep/d1/D1Test"
import { Drizzle } from "@beep/d1/Drizzle"

import {
  Count,
  Far,
  Flag,
  Huge,
  Label,
  Mixed,
  Position,
  Quoted,
  Ratio,
  Unit,
  Whole,
  createTable,
  helpedCount,
  helpedTables
} from "./fixtures/Helped.ts"

/** Makes every fixture table, as drizzle-kit would write it. */
const tables = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient
  yield* Effect.forEach(helpedTables, (table) => sql.unsafe(createTable(table)), { concurrency: 1, discard: true })
})

/** A fresh database with the fixture's tables, made once for every test of the file. */
const Database = Layer.effectDiscard(tables).pipe(
  Layer.provideMerge(
    D1Test.layer(D1TestOptions.make({ migrations: new URL("./fixtures/checked migrations", import.meta.url) }))
  )
)

const runs = { arbitrary: { runs: 60 } }

/** Any value a write may bind to one column: text, a number, or NULL. */
const Bindable = S.Union([S.String, S.Finite, S.Null])
type Bindable = typeof Bindable.Type

/** A name as SQLite quotes it: in double quotes, each `"` in it doubled. */
const quotedName = (name: string): string => `"${Str.replaceAll('"', '""')(name)}"`

/** Printable ASCII text of up to `most` characters: the domain where a length check is exact. */
const ascii = (most: number) => S.String.check(S.isPattern(new RegExp(`^[ -~]{0,${most}}$`)))

/** Lower-case words: text no SQLite affinity reads as a number. */
const Word = S.String.check(S.isPattern(/^[a-z]{1,6}$/))

/** Text of any code points, lone surrogates and NUL included. */
const AnyText = S.Int.check(S.isBetween({ minimum: 0, maximum: 0x10ffff })).pipe(
  S.Array,
  Arbitrary.schema,
  Arbitrary.map((points) =>
    A.join(
      A.map(points, (point) => String.fromCodePoint(point)),
      ""
    )
  )
)

/** Where a property writes: a table, the column it writes, and the values bound beside it. */
interface Target {
  readonly table: string
  readonly column: string
  readonly beside: ReadonlyArray<readonly [string, Bindable]>
}

/**
 * Writes one value through `D1.run` and says what became of it: `None` when the table took it, the defect when a
 * named check refused it. Any other failure is tried again twice and then fails the test with D1's words. The row is
 * taken away again however the write ended, that statement tried again twice as well.
 */
const written = Effect.fnUntraced(function* ({
  target,
  value
}: {
  readonly target: Target
  readonly value: Bindable
}): Effect.fn.Return<O.Option<D1CheckRefused>, D1Error | SqlError.SqlError, D1 | SqlClient.SqlClient> {
  const sql = yield* SqlClient.SqlClient
  const d1 = yield* D1
  const columns = A.append(
    A.map(target.beside, ([name]) => name),
    target.column
  )
  const values = A.append(
    A.map(target.beside, ([, bound]) => bound),
    value
  )
  const insert = D1.statement({
    Request: S.Array(Bindable),
    Result: NoRows,
    execute: (bound) =>
      sql.unsafe(
        `INSERT INTO ${quotedName(target.table)} (${A.join(A.map(columns, quotedName), ", ")}) VALUES (${A.join(
          A.map(bound, () => "?"),
          ", "
        )})`,
        bound
      )
  })
  return yield* d1.run(insert(values)).pipe(
    Effect.retry({ times: 2 }),
    Effect.as(O.none<D1CheckRefused>()),
    Effect.catchCause((cause) =>
      O.match(
        A.findFirst(
          A.map(A.filter(cause.reasons, Cause.isDieReason), (reason) => reason.defect),
          S.is(D1CheckRefused)
        ),
        { onNone: () => Effect.failCause(cause), onSome: Effect.succeedSome }
      )
    ),
    Effect.ensuring(
      sql.unsafe(`DELETE FROM ${quotedName(target.table)}`).pipe(Effect.retry({ times: 2 }), Effect.orDie)
    )
  )
})

/** The defect a refusal by the check `<table>_<column>_<rule>` dies with. */
const refusedBy = (parts: CheckParts.Encoded): O.Option<D1CheckRefused> =>
  O.some(D1CheckRefused.make({ table: parts.table, check: CheckParts.make(parts) }))

/** What a property expects of a value: taken when `accepts` says so, otherwise refused by the named check. */
const expected = (verdict: { readonly accepts: boolean; readonly check: CheckParts.Encoded }) =>
  verdict.accepts ? O.none<D1CheckRefused>() : refusedBy(verdict.check)

const unit = { table: "helpedUnit", column: "uom", beside: [] } as const
const count = { table: "helpedCount", column: "count", beside: [] } as const
const order = { table: "helpedCount", column: "order", beside: [["count", 1]] } as const
const ratio = { table: "helpedRatio", column: "ratio", beside: [] } as const
const label = { table: "helpedLabel", column: "label", beside: [] } as const
const flag = { table: "helpedFlag", column: "flag", beside: [] } as const
const at = { table: "helpedFlag", column: "at", beside: [["flag", 1]] } as const
const quoted = { table: "helpedQuoted", column: 'we"ird', beside: [] } as const
const whole = {
  table: "helpedReal",
  column: "whole",
  beside: [
    ["mixed", "a"],
    ["raw", "a"]
  ]
} as const
const mixed = {
  table: "helpedReal",
  column: "mixed",
  beside: [
    ["whole", 1],
    ["raw", "a"]
  ]
} as const
const raw = {
  table: "helpedReal",
  column: "raw",
  beside: [
    ["whole", 1],
    ["mixed", "a"]
  ]
} as const

const big = {
  table: "helpedHuge",
  column: "big",
  beside: [
    ["amount", 2],
    ["far", 2 ** 62]
  ]
} as const
const amount = {
  table: "helpedHuge",
  column: "amount",
  beside: [
    ["big", 2],
    ["far", 2 ** 62]
  ]
} as const
const far = {
  table: "helpedHuge",
  column: "far",
  beside: [
    ["big", 2],
    ["amount", 2]
  ]
} as const

/**
 * A number SQLite stores as the number JavaScript reads: a real that is not whole, or a whole number within
 * JavaScript's safe integers. SQLite stores any whole number below 2^63 as an integer, so on an INTEGER column a check
 * without an upper end takes 2^53 and the whole numbers above it, which `isInt` refuses: that edge has its own test.
 */
const SafeNumber = S.Finite.check(
  S.makeFilter((n: number) => !Number.isInteger(n) || Number.isSafeInteger(n), {
    expected: "a number that is not whole, or a safe integer"
  })
)

/** Texts and numbers near a list of `"a"` and `1`: the text "1" among them, which a TEXT column compares equal to 1. */
const NearMixed = S.Union([
  Mixed,
  // literal-case: SQLite TEXT affinity specimens, including numeric-looking strings.
  S.Literals(["1", "2", "b"]),
  S.Int.check(S.isBetween({ minimum: -2, maximum: 3 })),
  S.Finite,
  Word
])

layer(Database, { timeout: "120 seconds" })("the check helper on D1", (it) => {
  it.effect.prop(
    "a LiteralKit's list takes exactly its literals, a quote and a break-out attempt among them",
    [Arbitrary.schema(S.Union([Unit, ascii(12)]))],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: unit, value })
      expect(outcome).toEqual(
        expected({ accepts: S.is(Unit)(value), check: { table: "helpedUnit", column: "uom", rule: "known" } })
      )
    }),
    runs
  )

  it.effect.prop(
    "an integer range takes exactly the integers in it: no real, no text, nothing outside",
    [Arbitrary.schema(S.Union([Count, S.Int.check(S.isBetween({ minimum: -5000, maximum: 5000 })), S.Finite, Word]))],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: count, value })
      expect(outcome).toEqual(
        expected({ accepts: S.is(Count)(value), check: { table: "helpedCount", column: "count", rule: "count" } })
      )
    }),
    runs
  )

  it.effect.prop(
    "an Option stored as NULL takes NULL and what its value takes, in a column named order",
    [Arbitrary.schema(S.Union([S.Null, S.Int.check(S.isBetween({ minimum: -5, maximum: 5 })), SafeNumber, Word]))],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: order, value })
      expect(outcome).toEqual(
        expected({
          accepts: S.is(S.toEncoded(Position))(value),
          check: { table: "helpedCount", column: "order", rule: "position" }
        })
      )
    }),
    runs
  )

  it.effect.prop(
    "a range of reals takes exactly the numbers in it, the open end left out",
    [Arbitrary.schema(S.Union([Ratio, S.Finite.check(S.isBetween({ minimum: -1, maximum: 4 })), S.Finite, Word]))],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: ratio, value })
      expect(outcome).toEqual(
        expected({ accepts: S.is(Ratio)(value), check: { table: "helpedRatio", column: "ratio", rule: "range" } })
      )
    }),
    runs
  )

  it.effect.prop(
    "a length takes exactly the ASCII text of its length",
    [Arbitrary.schema(S.Union([Label, ascii(8)]))],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: label, value })
      expect(outcome).toEqual(
        expected({ accepts: S.is(Label)(value), check: { table: "helpedLabel", column: "label", rule: "length" } })
      )
    }),
    runs
  )

  it.effect.prop(
    "a length takes every text of any code points its schema takes",
    [AnyText],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: label, value })
      if (S.is(Label)(value)) {
        expect(outcome).toEqual(O.none())
      }
    }),
    runs
  )

  it.effect.prop(
    "a bit takes exactly 0 and 1",
    [Arbitrary.schema(S.Union([S.Int.check(S.isBetween({ minimum: -3, maximum: 3 })), S.Finite, Word]))],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: flag, value })
      expect(outcome).toEqual(
        expected({
          accepts: S.is(S.toEncoded(Flag))(value),
          check: { table: "helpedFlag", column: "flag", rule: "known" }
        })
      )
    }),
    runs
  )

  it.effect.prop(
    "Better Auth's date column takes every instant D1Instant writes and NULL, and refuses every number",
    [
      Arbitrary.schema(
        S.Union([S.toEncoded(D1Instant), S.Null, S.Int.check(S.isBetween({ minimum: -5, maximum: 5 })), S.Finite])
      )
    ],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: at, value })
      expect(outcome).toEqual(
        expected({ accepts: !P.isNumber(value), check: { table: "helpedFlag", column: "at", rule: "moment" } })
      )
    }),
    runs
  )

  it.effect.prop(
    "a column whose name needs quoting takes exactly its literals with quotes in them",
    [Arbitrary.schema(S.Union([Quoted, ascii(4)]))],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: quoted, value })
      expect(outcome).toEqual(
        expected({ accepts: S.is(Quoted)(value), check: { table: "helpedQuoted", column: "weird", rule: "known" } })
      )
    }),
    runs
  )

  it.effect.prop(
    "an integer on a REAL column takes exactly the whole numbers in its range, stored as reals",
    [Arbitrary.schema(S.Union([Whole, S.Int.check(S.isBetween({ minimum: -5000, maximum: 5000 })), S.Finite, Word]))],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: whole, value })
      expect(outcome).toEqual(
        expected({ accepts: S.is(Whole)(value), check: { table: "helpedReal", column: "whole", rule: "count" } })
      )
    }),
    runs
  )

  it.effect.prop(
    "a list of a text and a number on a BLOB column takes exactly its literals, never the text '1'",
    [Arbitrary.schema(NearMixed)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: raw, value })
      expect(outcome).toEqual(
        expected({ accepts: S.is(Mixed)(value), check: { table: "helpedReal", column: "raw", rule: "known" } })
      )
    }),
    runs
  )

  it.effect.prop(
    "a list of a text and a number on a TEXT column takes its text and refuses the text '1'",
    [Arbitrary.schema(NearMixed)],
    Effect.fnUntraced(function* ([value]): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError,
      D1 | SqlClient.SqlClient
    > {
      const outcome = yield* written({ target: mixed, value })
      // A TEXT column stores the number 1 as the text "1", which reads back as a text the schema refuses: refused too.
      expect(outcome).toEqual(
        expected({ accepts: value === "a", check: { table: "helpedReal", column: "mixed", rule: "known" } })
      )
    }),
    runs
  )

  it.effect(
    "takes a whole number from 2^53 to below 2^63 on an INTEGER column where isInt refuses it, and refuses 2^63 and beyond",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error | SqlError.SqlError, D1 | SqlClient.SqlClient> {
      const taken = [2 ** 53, 2 ** 53 + 2, 2 ** 62]
      const refused = [2 ** 63, 1e300]
      const outcomes = yield* Effect.forEach(
        A.appendAll(taken, refused),
        (value) => written({ target: order, value }),
        {
          concurrency: 1
        }
      )
      expect(A.map(A.appendAll(taken, refused), S.is(S.toEncoded(Position)))).toEqual([
        false,
        false,
        false,
        false,
        false
      ])
      expect(outcomes).toEqual([
        O.none(),
        O.none(),
        O.none(),
        refusedBy({ table: "helpedCount", column: "order", rule: "position" }),
        refusedBy({ table: "helpedCount", column: "order", rule: "position" })
      ])
    })
  )

  it.effect(
    "takes a whole number beyond the safe integers wherever its schema takes it, on an INTEGER and a NUMERIC column",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error | SqlError.SqlError, D1 | SqlClient.SqlClient> {
      // Each list value, the doubles beside 2^62 and -2^63, a number not listed and one beyond every integer.
      const listValues = [1e21, -(2 ** 63), 2 ** 62, 2, 2 ** 62 + 1024, 2 ** 62 - 512, -(2 ** 63) - 2048, 3, 1e22]
      const farValues = [2 ** 62, 2 ** 62 + 1024, 2 ** 63, 1e300, 2 ** 62 - 512, 0, -(2 ** 63)]
      const writes = A.appendAll(
        A.flatMap(listValues, (value) => [
          { target: big, value, accepts: S.is(Huge)(value), rule: "known" },
          { target: amount, value, accepts: S.is(Huge)(value), rule: "known" }
        ]),
        A.map(farValues, (value) => ({ target: far, value, accepts: S.is(Far)(value), rule: "range" }))
      )
      const outcomes = yield* Effect.forEach(writes, (write) => written(write), { concurrency: 1 })
      expect(A.map(writes, (write) => write.accepts)).toEqual([
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        true,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
        true,
        true,
        true,
        true,
        false,
        false,
        false
      ])
      expect(outcomes).toEqual(
        A.map(writes, (write) =>
          expected({
            accepts: write.accepts,
            check: { table: "helpedHuge", column: write.target.column, rule: write.rule }
          })
        )
      )
    })
  )

  it.effect(
    "refuses the text '1' on a TEXT column whose list holds the number 1",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, D1Error | SqlError.SqlError, D1 | SqlClient.SqlClient> {
      const textOne = yield* written({ target: mixed, value: "1" })
      const five = yield* written({ target: whole, value: 5 })
      expect(textOne).toEqual(refusedBy({ table: "helpedReal", column: "mixed", rule: "known" }))
      expect(five).toEqual(O.none())
    })
  )

  it.effect(
    "stores a literal written to break out of its quotes as itself, and the table is still there",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError | S.SchemaError,
      D1 | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const breakOut = "'); DROP TABLE helpedUnit; --"
      yield* sql`INSERT INTO helpedUnit (uom) VALUES (${breakOut})`
      const rows = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ uom: S.String }),
        execute: () => sql`SELECT uom FROM helpedUnit`
      })(undefined)
      yield* sql`DELETE FROM helpedUnit`
      expect(rows).toEqual([{ uom: breakOut }])
    })
  )

  it.effect(
    "dies with the helper's name from a Drizzle-built write in a batch, and writes nothing of the batch",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      D1Error | SqlError.SqlError | S.SchemaError | readonly [NoRows, NoRows],
      D1 | Drizzle | SqlClient.SqlClient
    > {
      const sql = yield* SqlClient.SqlClient
      const d1 = yield* D1
      const insert = yield* Drizzle.statement({
        Request: S.Struct({ count: S.Finite }),
        Result: NoRows,
        build: ({ request, db }) => db.insert(helpedCount).values(request)
      })
      const cause = yield* d1.batch([insert({ count: 7 }), insert({ count: 1001 })]).pipe(Effect.sandbox, Effect.flip)
      const rows = yield* SqlSchema.findAll({
        Request: S.Void,
        Result: S.Struct({ count: S.Finite }),
        execute: () => sql`SELECT count FROM helpedCount`
      })(undefined)
      expect(A.map(A.filter(cause.reasons, Cause.isDieReason), (reason) => reason.defect)).toEqual([
        D1CheckRefused.make({
          table: "helpedCount",
          check: CheckParts.make({ table: "helpedCount", column: "count", rule: "count" })
        })
      ])
      expect(rows).toEqual([])
    })
  )
})

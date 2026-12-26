/**
 * What a confirm writes travels to D1 as JSON a statement reads with json_each. So every piece bound is a JSON array of
 * exactly the values it was cut from, in their order, and a list is cut by the bytes its JSON really has, never past
 * what D1 takes in one value.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { UnknownValue } from "@beep/schema/Wire"

import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { BatchOutcome } from "@inventory/catalog-domain/Draft/values/BatchOutcome.value"

import { jsonPieces, piece } from "../src/internal/pieces.ts"

const pieceBytes = 1_000_000
const runs = { arbitrary: { runs: 200 } }

const anOutcome = Arbitrary.schema(BatchOutcome)
const OutcomesPiece = piece(BatchOutcome)
type OutcomesPiece = typeof OutcomesPiece.Type

const readBoundRows = S.decodeEffect(S.fromJsonString(S.Array(S.Unknown)))
/** One row as its own JSON says it: JSON has no negative zero, which a drawn number may be. */
const asJson = Effect.fnUntraced(function* (row: unknown): Effect.fn.Return<unknown, S.SchemaError> {
  const text = yield* UnknownValue.FromJson.encodeEffect(row)
  return yield* UnknownValue.FromJson.decodeEffect(text)
})
const assertPiece = Effect.fnUntraced(function* (outcomes: OutcomesPiece): Effect.fn.Return<void, S.SchemaError> {
  const text = yield* S.encodeEffect(OutcomesPiece)(outcomes)
  const rows = yield* readBoundRows(text)
  const expected = yield* Effect.forEach(
    outcomes,
    (one) => Effect.flatMap(S.encodeEffect(BatchOutcome)(BatchOutcome.make(one)), asJson),
    { concurrency: 1 }
  )
  expect(rows).toEqual(expected)
})

/**
 * Text long enough to reach a piece's limit, written as one character repeated: its bytes as JSON are known from the
 * character alone, with no encoder. A quote is escaped (two bytes), "é" is two bytes of UTF-8 and "€" three.
 */
class LongText extends S.Opaque<LongText, { readonly brand: unique symbol }>()(
  S.Struct({
    size: S.Int.check(S.isBetween({ minimum: 1, maximum: 1_000_010 })),
    // literal-case: exact cell characters exercise row round trips
    char: S.Literals(["a", "é", '"', "€"])
  })
) {}

// Most generated values cluster around the lengths where one piece fills up.
class BoundaryText extends S.Opaque<BoundaryText, { readonly brand: unique symbol }>()(
  S.Struct({
    ...LongText.fields,
    size: S.Union([
      S.Int.check(S.isBetween({ minimum: 1, maximum: 1000 })),
      S.Int.check(S.isBetween({ minimum: 333_320, maximum: 333_350 })),
      S.Int.check(S.isBetween({ minimum: 499_990, maximum: 500_010 })),
      S.Int.check(S.isBetween({ minimum: 999_990, maximum: 1_000_010 }))
    ])
  })
) {}

const bytesPerChar: R.ReadonlyRecord<LongText["char"], number> = { a: 1, é: 2, '"': 2, "€": 3 }

/**
 * A piece drawn to land on the edge: one to three values of up to 100,000 characters, then a last value of "a"s sized
 * so the piece of them all has exactly `offset` bytes more than a piece may hold.
 */
class AtTheEdge extends S.Opaque<AtTheEdge, { readonly brand: unique symbol }>()(
  S.Struct({
    before: S.NonEmptyArray(
      S.Struct({
        size: S.Int.check(S.isBetween({ minimum: 1, maximum: 100_000 })),
        char: LongText.fields.char
      })
    ).check(S.isMaxLength(3)),
    offset: S.Int.check(S.isBetween({ minimum: -2, maximum: 2 }))
  })
) {}

/** The bytes of a value's JSON: its characters, and the two quotes around it. */
const jsonBytes = (long: Pick<LongText, "size" | "char">): number => 2 + long.size * bytesPerChar[long.char]

/** The bytes of a piece's JSON: its brackets, its values, and a comma between each two. */
const pieceSize = (values: ReadonlyArray<Pick<LongText, "size" | "char">>): number =>
  2 + A.reduce(values, 0, (sum, long) => sum + jsonBytes(long)) + Math.max(0, values.length - 1)

const outcome = BatchOutcome.make({
  importId: BatchOutcome.fields.importId.make("import-1"),
  rowNumber: 2,
  part: 0,
  sku: "AAT-7076",
  name: "Brass Washer M6",
  outcome: "Created",
  reason: "",
  decidedBy: DecidedBy.cases.Nobody.make({})
})

describe("the rows a confirm writes", () => {
  it.effect("binds distinct rows in the supplied order", () =>
    assertPiece([
      BatchOutcome.make(Struct.assign(outcome, { sku: "ZZZ-0100", rowNumber: 19 })),
      BatchOutcome.make(Struct.assign(outcome, { sku: "AAA-0100", rowNumber: 3 }))
    ])
  )

  it.effect.prop(
    "a bound piece preserves every field of each individually encoded row in order",
    [Arbitrary.schema(OutcomesPiece)],
    ([outcomes]) => assertPiece(outcomes),
    runs
  )

  it.effect.prop(
    "a list is cut into pieces that hold every row once, in order, none over its count",
    [Arbitrary.array(anOutcome), Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 4 })))],
    Effect.fnUntraced(function* ([outcomes, most]): Effect.fn.Return<void, S.SchemaError> {
      const pieces = yield* jsonPieces(outcomes, { of: BatchOutcome, most })
      expect(A.flatten(pieces)).toEqual(outcomes)
      A.forEach(pieces, (group) => expect(group.length).toBeLessThanOrEqual(most))
    }),
    runs
  )

  it.effect.prop(
    "long values are cut by their bytes: a piece of several stays within the limit, one too long goes alone, and no " +
      "piece is cut while the next value still fits",
    [
      Arbitrary.array(Arbitrary.schema(BoundaryText), { minLength: 1, maxLength: 6 }),
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 6 })))
    ],
    Effect.fnUntraced(function* ([longs, most]): Effect.fn.Return<void, S.SchemaError> {
      const texts = A.map(longs, (long) => Str.repeat(long.size)(long.char))
      const pieces = yield* pipe(texts, jsonPieces({ of: S.String, most }))
      expect(A.flatten(pieces)).toEqual(texts)
      // The pieces as the values drawn, in order, so each is measured from the drawing alone.
      const [, drawn] = A.mapAccum(pieces, 0, (at, group) => {
        const next = at + group.length
        return [next, A.take(A.drop(longs, at), group.length)]
      })
      A.forEach(drawn, (group, index) => {
        if (group.length > 1) expect(pieceSize(group)).toBeLessThanOrEqual(pieceBytes)
        const next = O.flatMap(A.get(drawn, index + 1), A.head)
        const fits = O.map(next, (value) => group.length < most && pieceSize(A.append(group, value)) <= pieceBytes)
        if (index + 1 < drawn.length) assertSome(fits, false)
      })
    }),
    { arbitrary: { runs: 40 } }
  )

  it.effect.prop(
    "a piece holds the next value exactly when its JSON with that value has no more bytes than a piece may",
    [Arbitrary.schema(AtTheEdge)],
    Effect.fnUntraced(function* ([edge]): Effect.fn.Return<void, S.SchemaError> {
      // Brackets, the values before, a comma and the last value's quotes: the rest of the limit is its "a"s.
      const last = LongText.make({ size: pieceBytes + edge.offset - pieceSize(edge.before) - 3, char: "a" })
      const longs = A.append(edge.before, last)
      const texts = A.map(longs, (long) => Str.repeat(long.size)(long.char))
      expect(pieceSize(longs)).toBe(pieceBytes + edge.offset)
      const pieces = yield* jsonPieces(texts, { of: S.String, most: 10 })
      const before = A.map(edge.before, (long) => Str.repeat(long.size)(long.char))
      expect(pieces).toEqual(edge.offset <= 0 ? [texts] : [before, [Str.repeat(last.size)("a")]])
    }),
    { arbitrary: { runs: 100 } }
  )
})

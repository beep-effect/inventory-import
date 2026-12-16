/**
 * The items a confirm writes travel to D1 as JSON a statement reads with json_each, and the unique index on
 * (organizationId, skuKey) is what makes a second load of the same file add nothing. So every item written carries the
 * key its SKU is compared by, every piece bound is a JSON array of exactly the items it was cut from, and a list is cut
 * by the bytes its JSON really has, never past what D1 takes in one value. The key is worked out on every write and
 * dropped on every read, so an item comes back whole and with no key of its own.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { active, discontinued, inactive } from "@inventory/catalog-contract/Item/values/Stocking.value"

import { ItemInsert, ItemsPiece } from "../src/internal/importRows.ts"
import { jsonPieces } from "../src/internal/pieces.ts"

const pieceBytes = 1_000_000
const runs = { arbitrary: { runs: 200 } }

const anItem = Arbitrary.schema(ItemInsert)

const readBoundRows = S.decodeEffect(S.fromJsonString(S.Array(S.Unknown)))
const assertPiece = Effect.fnUntraced(function* (items: ItemsPiece): Effect.fn.Return<void, S.SchemaError> {
  const text = yield* S.encodeEffect(ItemsPiece)(items)
  const rows = yield* readBoundRows(text)
  const expected = yield* Effect.forEach(items, (item) => ItemInsert.encodeEffect(ItemInsert.make(item)), {
    concurrency: 1
  })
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

/**
 * An item as a confirm writes it: a replace's row, so its id is "", and the key its SKU is unique by. A SKU an item
 * holds is already its own key (`skuPattern`), so the key written is the SKU.
 */
const written: ItemInsert.Encoded = {
  sku: "AAT-7076",
  name: "Brass Washer M6",
  description: "Brass washer m6 for general use.",
  category: "Components",
  uom: "BX",
  unitCost: "12.5",
  quantityOnHand: 2455,
  reorderPoint: null,
  isActive: 1,
  discontinuedOn: null,
  lotTracked: false,
  tags: ["rohs"],
  firstReceivedOn: null,
  dimensions: { length: 69, width: 27.3, height: 45.4, unit: "cm" },
  vendors: [],
  id: "",
  rowNumber: 12,
  part: 0,
  skuKey: "AAT-7076"
}

/** That item as the codec reads it: no `skuKey`, which is worked out again on every write. */
const dimensions = Dimensions.makeOption({ length: 69, width: 27.3, height: 45.4, unit: "cm" })
assertTrue(O.isSome(dimensions), "the captured dimensions must satisfy the schema")

const item = ItemInsert.make({
  sku: "AAT-7076",
  name: "Brass Washer M6",
  description: O.some("Brass washer m6 for general use."),
  category: "Components",
  uom: "BX",
  unitCost: BigDecimal.fromStringUnsafe("12.5"),
  quantityOnHand: 2455,
  reorderPoint: O.none(),
  stocking: active,
  lotTracked: false,
  tags: ["rohs"],
  firstReceivedOn: O.none(),
  dimensions,
  vendors: [],
  id: "",
  rowNumber: 12,
  part: 0
})

const items = new TestSchema.Asserts(ItemInsert)
// Two items are the same when their values are, field by field, as the codec's own equivalence says: a cost by its
// value, never by the fields a decimal happens to keep inside it.

describe("an item as a confirm writes it", () => {
  it.effect("is written with every field and the key of its SKU", () => items.encoding().succeedEffect(item, written))

  it.effect("writes inactive and discontinued stocking with their exact columns", () =>
    Effect.andThen(
      items
        .encoding()
        .succeedEffect(ItemInsert.make(Struct.assign(item, { stocking: inactive })), { ...written, isActive: 0 }),
      items
        .encoding()
        .succeedEffect(
          ItemInsert.make(Struct.assign(item, { stocking: discontinued(DateTime.makeUnsafe("2025-02-26")) })),
          {
            ...written,
            isActive: 0,
            discontinuedOn: "2025-02-26"
          }
        )
    )
  )

  it.effect(
    "reads back without its key, whatever key was written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const read = yield* ItemInsert.decodeEffect(written)
      assertTrue(ItemInsert.equivalence(read, item), "the written item reads back as the item")
      const readOtherKey = yield* ItemInsert.decodeEffect({ ...written, skuKey: "aat 7076" })
      assertTrue(ItemInsert.equivalence(readOtherKey, item), "an item written with another key reads back as the item")
      expect(A.map([read, readOtherKey], P.hasProperty("skuKey"))).toEqual([false, false])
    })
  )

  it.effect("is written and read back as itself, for every item a confirm can write", () =>
    items.verifyRoundTripEffect()
  )
})

describe("the items a confirm writes", () => {
  it.effect.prop(
    "an item is written with the key of its own SKU",
    [anItem],
    Effect.fnUntraced(function* ([item]): Effect.fn.Return<void, S.SchemaError> {
      const row = yield* ItemInsert.encodeEffect(item)
      expect(row.skuKey).toBe(skuKey({ sku: row.sku }))
    }),
    runs
  )

  it.effect("binds distinct items and quantities in the supplied order", () =>
    assertPiece([
      ItemInsert.make(Struct.assign(item, { sku: "ZZZ-0100", quantityOnHand: 19 })),
      ItemInsert.make(Struct.assign(item, { sku: "AAA-0100", quantityOnHand: 3 }))
    ])
  )

  it.effect.prop(
    "a bound piece preserves every field of each individually encoded item in order",
    [Arbitrary.schema(ItemsPiece)],
    ([items]) => assertPiece(items),
    runs
  )

  it.effect.prop(
    "a list is cut into pieces that hold every item once, in order, none over its count",
    [Arbitrary.array(anItem), Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 4 })))],
    Effect.fnUntraced(function* ([items, most]): Effect.fn.Return<void, S.SchemaError> {
      const pieces = yield* jsonPieces(items, { of: ItemInsert, most })
      expect(A.flatten(pieces)).toEqual(items)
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
        if (index + 1 < drawn.length) {
          assertTrue(O.isSome(next), "expected the tested value to be present")
          const fits = group.length < most && pieceSize(A.append(group, next.value)) <= pieceBytes
          expect(fits).toBe(false)
        }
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

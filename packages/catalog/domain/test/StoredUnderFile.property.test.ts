/**
 * The stored items a screen is given (`storedUnderFile`) against all the organization has: over any file, any items,
 * any column chosen for the SKU, any decisions with typed codes, and stored suggestions, `review` and the check of a
 * cell while it is typed say the same of either. Then the two cases that would hurt a person if they were lost, each
 * alone: a code taken by an item the file never names, and an item only another column names.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Utf8 from "@beep/text/Utf8"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { noHistory, recheckRow, review } from "@inventory/catalog-domain/Review/Review.rules"
import { storedPageOf, storedPieceOf, storedUnderFile } from "@inventory/catalog-domain/Review/StoredUnderFile.rules"

import { confirmStock } from "./confirmFixture.ts"
import { headings, item, tableOf } from "./matchedColumns.ts"

const codes = ["AAA-0001", "AAA-0002", "AAA-0003", "AAA-0004", "AAA-0005", "AAA-0006"] as const
/** A code as a file or a person writes it: in any case, with spaces round it, or none at all. */
// literal-case: SKU text as a file holds it.
const Written = S.Literals([...codes, " aaa-0001 ", "aaa-0004", "AAA-0009", "bolt", ""])

const Lines = S.NonEmptyArray(
  S.Struct({
    sku: Written,
    "Alt code": Written,
    // literal-case: Names as a file holds them.
    name: S.Literals(["Oak Crate", "Steel Bolt", "AAA-0003", ""]),
    // literal-case: Costs as a file writes them.
    unit_cost: S.Literals(["12.50", "3", "about 4"])
  })
).check(S.isMaxLength(5))
const Held = S.Array(S.Struct({ sku: S.Literals(codes), fields: ItemFields })).check(S.isMaxLength(6))
const Decided = S.Array(
  S.Struct({
    typed: S.Option(Written),
    stored: S.Literals(["Keep", "Replace", "Undecided"]),
    out: S.Boolean
  })
).check(S.isMaxLength(5))
/** The column a person chose for the SKU: any of the file's, none on purpose, or no choice made. */
const Chosen = S.Int.check(S.isBetween({ minimum: 0, maximum: headings.length - 1 })).pipe(S.Option, S.Option)

const boltFields = A.head(confirmStock).pipe(O.getOrThrow, fieldsOf)

interface Whole {
  readonly lines: ReadonlyArray<{
    readonly sku: string
    readonly "Alt code": string
    readonly name: string
    readonly unit_cost: string
  }>
  readonly held: ReadonlyArray<{ readonly sku: string; readonly fields: ItemFields }>
  readonly chosen: O.Option<O.Option<number>>
  readonly decided: ReadonlyArray<{
    readonly typed: O.Option<string>
    readonly stored: "Keep" | "Replace" | "Undecided"
    readonly out: boolean
  }>
}

const rowOf = (index: number): RowId => RowId.make(`row-${index + 2}`)

/** One item a code: the database holds one an organization and a SKU key. */
const heldOnce = (held: Whole["held"]): ReadonlyArray<ItemFields> =>
  A.dedupeWith(
    A.map(held, ({ sku, fields }) => ItemFields.make(Struct.assign(fields, { sku }))),
    (a: ItemFields, b: ItemFields) => skuKey(a) === skuKey(b)
  )

/** One review's input with all the organization has, and with what a screen is given of it. */
const inputsOf = (whole: Whole) => {
  const table = tableOf(
    A.map(whole.lines, (line) => ({ ...item, ...line })),
    "items.csv"
  )
  const storedItems = heldOnce(whole.held)
  const input = {
    ...noHistory,
    formatters: englishReviewFormatters,
    table,
    choices: A.map(whole.chosen.pipe(O.toArray), (column) =>
      MappingChoice.make({ field: "sku", column, by: "Person", at: 1 })
    ),
    decisions: R.fromEntries(
      A.map(
        A.take(whole.decided, whole.lines.length),
        (decided, index) =>
          [
            rowOf(index),
            RowDecision.fromFlags({
              stored: decided.stored,
              out: decided.out,
              edits: R.fromEntries(
                decided.typed.pipe(
                  O.toArray,
                  A.map((sku) => ["sku", sku] as const)
                )
              )
            })
          ] as const
      )
    ),
    suggestions: [
      Suggestion.cases.Name.make({
        id: SuggestionId.make("00000000-0000-4000-8000-000000000003"),
        rowId: rowOf(0),
        rowNumber: 2,
        from: "",
        to: "Hex nut",
        by: suggestedByRule,
        confidence: "Low",
        basis: ProposalEvidence.cases.Legacy.make({ text: "Description names a nut" })
      })
    ]
  }
  return {
    whole: { ...input, storedItems },
    given: { ...input, ...storedUnderFile({ table: O.some(table), storedItems }) }
  }
}

/** What the check of a cell says of each row, with each code typed in its SKU cell. */
const rechecked = (input: ReturnType<typeof inputsOf>["given"]) => {
  const check = recheckRow(input)
  return A.flatMap(review(input).rows, (row) =>
    A.map(Written.literals, (sku) => check({ id: row.id, values: { ...row.values, sku } }))
  )
}

/** Every piece of a list, the first as an answer shares it with the review, then each from where the last one ended. */
const piecesOf = (input: {
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly first: number
  readonly bytes: number
  readonly take: number
}) => {
  const { bytes, first, storedItems, take } = input
  const start = storedPieceOf({ storedItems, after: O.none(), bytes: first, take })
  return A.prepend(
    A.unfold(start.itemsAfter, (next) =>
      O.map(next, (after) => {
        const piece = storedPieceOf({ storedItems, after: O.some(after), bytes, take })
        return [piece, piece.itemsAfter] as const
      })
    ),
    start
  )
}

const itemsText = ItemFields.pipe(S.Array, S.fromJsonString, S.encodeOption)
/** The bytes of a piece's items as an answer carries them: one JSON list. */
const sizeOf = (items: ReadonlyArray<ItemFields>): number => itemsText(items).pipe(O.getOrThrow, Utf8.byteLength)

describe("the stored items, in pieces", () => {
  it.prop(
    "hold each item once, in the order of the SKU keys, and no piece over its bytes but one of a single item",
    [
      Arbitrary.schema(Held),
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: -50, maximum: 2_000 }))),
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 2_000 }))),
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 6 })))
    ],
    ([held, first, bytes, take]) => {
      const once = heldOnce(held)
      const pieces = piecesOf({ storedItems: once, first, bytes, take })
      const [head, ...rest] = pieces
      expect(
        A.map(
          A.flatMap(pieces, ({ items }) => items),
          skuKey
        )
      ).toEqual(A.sort(A.map(once, skuKey), Order.String))
      expect(A.isReadonlyArrayEmpty(head.items) || sizeOf(head.items) <= first + 1).toBe(true)
      expect(A.every(rest, ({ items }) => items.length === 1 || sizeOf(items) <= bytes + 1)).toBe(true)
      expect(A.every(pieces, ({ items }) => items.length <= take)).toBe(true)
    },
    { arbitrary: { runs: 300 } }
  )

  it.effect.prop(
    "read a few at a time, a page holds what the same page cut from all of them holds, and asks for no more than it needs",
    [
      Arbitrary.schema(Held),
      Arbitrary.schema(S.Literals(["", ...codes])),
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 2_000 }))),
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 6 }))),
      Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 1, maximum: 4 })))
    ],
    Effect.fnUntraced(function* ([held, after, bytes, take, atOnce]): Effect.fn.Return<void> {
      const storedItems = heldOnce(held)
      const asked = yield* Ref.make<ReadonlyArray<string>>([])
      const page = yield* storedPageOf({
        keys: A.map(storedItems, skuKey),
        read: (keys) =>
          Effect.as(
            Ref.update(asked, A.appendAll(keys)),
            A.filter(storedItems, (item) => A.contains(keys, skuKey(item)))
          ),
        after: O.some(after),
        bytes,
        take,
        atOnce
      })
      expect(page).toEqual(storedPieceOf({ storedItems, after: O.some(after), bytes, take }))
      expect((yield* Ref.get(asked)).length).toBeLessThan(page.items.length + atOnce + 1)
    }),
    { arbitrary: { runs: 300 } }
  )

  it("go on where the last ended when an item was stored or removed between them", () => {
    const stock = heldOnce(A.map(["AAA-0001", "AAA-0003", "AAA-0005"] as const, (sku) => ({ sku, fields: boltFields })))
    const first = storedPieceOf({ storedItems: stock, after: O.some(""), bytes: 1, take: 2 })
    expect([A.map(first.items, skuKey), first.itemsAfter]).toEqual([["AAA-0001"], O.some("AAA-0001")])
    const since = heldOnce(A.map(["AAA-0002", "AAA-0005"] as const, (sku) => ({ sku, fields: boltFields })))
    const second = storedPieceOf({ storedItems: since, after: first.itemsAfter, bytes: 10_000, take: 2 })
    expect([A.map(second.items, skuKey), second.itemsAfter]).toEqual([["AAA-0002", "AAA-0005"], O.none()])
  })
})

describe("the stored items a screen is given", () => {
  it.prop(
    "review a file as all the organization's items do, and check a typed cell the same",
    [Arbitrary.schema(S.Struct({ lines: Lines, held: Held, chosen: Chosen, decided: Decided }))],
    ([made]) => {
      const { whole, given } = inputsOf(made)
      expect(review(given)).toEqual(review(whole))
      expect(rechecked(given)).toEqual(rechecked(whole))
      // Each item once: whole, or as its key.
      expect(given.storedItems.length + given.takenKeys.length).toBe(whole.storedItems.length)
    },
    { arbitrary: { runs: 300 } }
  )

  /** What the check says of a code typed over the first row's. */
  const saidOf = (typed: { readonly given: ReturnType<typeof inputsOf>["given"]; readonly sku: string }) =>
    A.head(review(typed.given).rows).pipe(
      O.flatMap((row) => recheckRow(typed.given)({ id: row.id, values: { ...row.values, sku: typed.sku } })),
      O.map(({ problem }) => problem.kind)
    )
  const line = { sku: "AAA-0001", "Alt code": "AAA-0002", name: "Oak Crate", unit_cost: "3" } as const
  const stock = A.map(["AAA-0002", "AAA-0005"] as const, (sku) => ({ sku, fields: boltFields }))

  it("refuse a typed code of an item the file never names, held as its key alone", () => {
    const { given } = inputsOf({ lines: [line], held: stock, chosen: O.none(), decided: [] })
    expect(given.takenKeys).toEqual(["AAA-0005"])
    expect(saidOf({ given, sku: "aaa-0005" })).toEqual(O.some("Stored"))
  })

  it("compare a row with the item another column names, once that column is chosen for the SKU", () => {
    const { given } = inputsOf({ lines: [line], held: stock, chosen: O.some(O.some(7)), decided: [] })
    expect(headings[7]).toBe("Alt code")
    expect(A.map(review(given).rows, (row) => A.map(row.stored, (differs) => differs.field))).toEqual([
      expect.arrayContaining(["name", "unitCost"])
    ])
  })
})

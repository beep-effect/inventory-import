import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { DraftFact } from "@inventory/catalog-domain/Draft/values/DraftFact.value"
import { StoredDecisions, noStoredDecisions } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
import { Row } from "@inventory/catalog-domain/Reading/values/Row.value"
import { readCount, withPreferred } from "@inventory/catalog-domain/Review/CellReading.rules"
import { ReviewedRow } from "@inventory/catalog-domain/Review/Review.rules"
import { DateField } from "@inventory/catalog-domain/Review/values/DateField.value"

import { ReviewProgress } from "../src/Draft/ImportReview.query.ts"
import { unstocked } from "./confirmFixture.ts"

it.effect(
  "a row starts visible without extra cells and leaves both empty keys out when encoded",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const wire = { rowNumber: 2, cells: [] }
    const row = yield* S.decodeEffect(Row)(wire)
    expect(row).toEqual({ ...wire, extra: [], hidden: false })
    expect(Row.make(wire)).toEqual(row)
    const encoded = yield* S.encodeEffect(Row)(row)
    expect(encoded).toEqual(wire)
    expect(structuredClone(row)).toEqual(row)
    const full = Row.make({
      ...row,
      hidden: true,
      extra: [{ letter: "D", cell: { type: "text" as const, text: "kept" } }]
    })
    const written = yield* S.encodeEffect(Row)(full)
    const read = yield* S.decodeEffect(Row)(written)
    expect(read).toEqual(full)
  })
)

it("changing the preferred vendor preserves both missing keys and explicit nulls", () => {
  const written =
    '[{"vendor_name":"A","unit_cost":1},{"vendor_name":"B","unit_cost":2,"vendor_sku":null,"lead_time_days":null}]'
  expect(withPreferred({ text: written, keep: 1 })).toEqual(
    O.some(
      '[{"vendor_name":"A","unit_cost":1,"is_preferred":false},{"vendor_name":"B","vendor_sku":null,"unit_cost":2,"lead_time_days":null,"is_preferred":true}]'
    )
  )
})

it.prop("StoredDecisions generates only valid values", [Arbitrary.schema(StoredDecisions)], ([value]) => {
  expect(S.is(StoredDecisions)(value)).toBe(true)
})

it("constructs empty saved decisions and keeps the six maps required on the wire", () => {
  const wire = { decisions: {}, authors: {}, deciders: {}, savedAt: {}, lastSavedBy: {}, lastSavedOn: {} }
  expect(StoredDecisions.make({})).toEqual({ ...wire, saves: 0 })
  expect(noStoredDecisions).toEqual(StoredDecisions.make({}))
  expect(S.decodeOption(StoredDecisions)(wire)).toEqual(O.some(noStoredDecisions))
  expect(S.decodeUnknownOption(StoredDecisions)({ saves: 0 })).toEqual(O.none())
})

it.effect(
  "encodes ordinary counts without a Redo marker and round-trips a named Redo",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const ordinary = DraftFact.cases.Counted.make({ change: 2, group: false })
    expect(ordinary.redoes).toEqual(O.none())
    const written = yield* S.encodeEffect(DraftFact)(ordinary)
    expect(written).toMatchObject({ change: 2, group: false })
    expect(written).not.toHaveProperty("redoes")
    const redo = DraftFact.cases.Counted.make({ change: 3, group: true, redoes: O.some(1) })
    const encoded = yield* S.encodeEffect(DraftFact)(redo)
    const decoded = yield* S.decodeEffect(DraftFact)(encoded)
    expect(decoded).toEqual(redo)
  })
)

it("recognizes only the two date fields", () => {
  const read = S.decodeUnknownOption(DateField)
  expect(read("firstReceivedOn")).toEqual(O.some("firstReceivedOn"))
  expect(read("discontinuedOn")).toEqual(O.some("discontinuedOn"))
  expect(read("quantityOnHand")).toEqual(O.none())
})

it.each([
  { text: " 00012 ", expected: O.some(12) },
  { text: "123456789012", expected: O.some(123456789012) },
  { text: "1234567890123", expected: O.none() },
  { text: "+12", expected: O.none() },
  { text: "1,200", expected: O.none() },
  { text: "12.5", expected: O.none() }
])("reads count text $text by the same digit rule", ({ text, expected }) => {
  expect(readCount(text)).toEqual(expected)
})

it("accepts zero and positive review counts and generates no negatives", () => {
  const counts = { needsAtStart: 0, needs: 0, decision: 0, cannot: 0, ready: 1, fixedRows: 0, fixedCells: 0, rows: 1 }
  const read = S.decodeUnknownOption(ReviewProgress)
  expect(O.isSome(read(counts))).toBe(true)
  expect(read({ ...counts, ready: -1 })).toEqual(O.none())
  new TestSchema.Asserts(ReviewProgress).arbitrary().verifyGeneration({ runs: 30 })
})

it("requires ready rows to carry an item and forbids item or replacement data on blocked rows", () => {
  const ready = O.getOrThrow(A.findFirst(unstocked.rows, ReviewedRow.guards.ready))
  const cannot = O.getOrThrow(A.findFirst(unstocked.rows, ReviewedRow.guards.cannot))
  const valid = S.is(ReviewedRow)
  expect(valid(ready)).toBe(true)
  expect(valid(cannot)).toBe(true)
  expect(valid({ ...ready, item: O.none() })).toBe(false)
  expect(valid({ ...cannot, item: ready.item })).toBe(false)
  expect(valid({ ...cannot, update: true })).toBe(false)
  expect(valid({ ...cannot, status: "ready" })).toBe(false)
})

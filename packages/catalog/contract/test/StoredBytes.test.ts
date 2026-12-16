/**
 * What is stored keeps its bytes. The fixtures include columns captured after importing the messy sample and a
 * deliberately unmatched column choice. Decoding and encoding them preserves the original text.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { Stocking, discontinuedOn, isActive, stockingOf } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"

const sameBytes: {
  <A, I extends string>(codec: S.Codec<A, I>): (stored: I) => Effect.Effect<void, S.SchemaError>
  <A, I extends string>(stored: I, codec: S.Codec<A, I>): Effect.Effect<void, S.SchemaError>
} = dual(2, <A, I extends string>(stored: I, codec: S.Codec<A, I>): Effect.Effect<void, S.SchemaError> =>
  S.decodeEffect(codec)(stored).pipe(
    Effect.flatMap(S.encodeEffect(codec)),
    Effect.map((again) => {
      expect(again).toBe(stored)
    })
  )
)

const headJson =
  '{"fileName":"items_messy_min_level.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"Item Name"},{"index":1,"letter":"B","label":"Reorder Pt"},{"index":2,"letter":"C","label":"SKU"}],"notes":[{"kind":"headerSpaces","level":"Info","message":"1 column name has spaces at the start or end (\\"SKU \\"); kept as found.","rows":[1]},{"kind":"blankRows","level":"Info","message":"Skipped 1 blank row: row 123.","rows":[123]}]}'
const rowJson =
  '{"rowNumber":2,"cells":[{"text":"Fiberglass Crate"},{"text":""},{"text":"XRR-0266"},{"text":"false"},{"text":"2025-02-26"},{"text":"2024-01-03"},{"text":"3911"},{"text":"fragile"},{"text":"BX"},{"text":"packaging"},{"text":"Fiberglass crate, general purpose"},{"text":"4.58"}]}'

describe("stored JSON", () => {
  it.effect(
    "preserves a deliberate unmatch and its saved revision",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const stored = '[{"field":"reorderPoint","column":null,"by":"Person","at":12}]'
      const choice = MappingChoice.make({ field: "reorderPoint", column: O.none(), by: "Person", at: 12 })
      const asserts = new TestSchema.Asserts(MappingChoice.pipe(S.Array, S.fromJsonString))
      yield* asserts.decoding().succeedEffect(stored, [choice])
      yield* asserts.encoding().succeedEffect([choice], stored)
    })
  )

  it.effect(
    "a decision, the column choices, a file's head and a staged row decode and encode to the same bytes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      yield* sameBytes('{"accepted":["quantityOnHand"]}', S.fromJsonString(RowDecision))
      yield* sameBytes("{}", S.fromJsonString(RowDecision))
      yield* sameBytes('{"out":true}', S.fromJsonString(RowDecision))
      yield* sameBytes('{"kept":true}', S.fromJsonString(RowDecision))
      yield* sameBytes('{"out":true,"kept":true}', S.fromJsonString(RowDecision))
      const Choices = MappingChoice.pipe(S.Array, S.fromJsonString)
      yield* sameBytes('[{"field":"reorderPoint","column":1,"by":"Person","at":12}]', Choices)
      // A choice stored before a match named its revision is read as made before every decision.
      const older = yield* MappingChoice.Collection.FromJson.decodeEffect(
        '[{"field":"reorderPoint","column":1,"by":"Person"}]'
      )
      expect(older).toEqual([{ field: "reorderPoint", column: O.some(1), by: "Person", at: 0 }])
      yield* sameBytes(headJson, StagedHeadJson)
      yield* sameBytes(rowJson, S.fromJsonString(StagedRow))
    })
  )
})

describe("stocking", () => {
  it.effect(
    "is what the two stored columns say, and says them back; active with a day has no way to be written",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const pairs = [
        { isActive: true, discontinuedOn: O.none<DateTime.Utc>(), kind: "Active" },
        { isActive: false, discontinuedOn: O.none<DateTime.Utc>(), kind: "Inactive" },
        { isActive: false, discontinuedOn: O.some(DateTime.makeUnsafe("2025-02-26")), kind: "Discontinued" }
      ]
      for (const pair of pairs) {
        const stocking = stockingOf(pair)
        expect([stocking.kind, isActive(stocking), discontinuedOn(stocking)]).toEqual([
          pair.kind,
          pair.isActive,
          pair.discontinuedOn
        ])
      }
      // The pair the table's CHECK refuses: on the wire the day is dropped with the case that cannot hold it, and a
      // discontinued item with no day is refused.
      const activeWithDay = yield* Stocking.decodeUnknownEffect({ kind: "Active", on: "2025-02-26" })
      const written = yield* Stocking.encodeEffect(activeWithDay)
      expect(written).toEqual({ kind: "Active" })
      const noDay = yield* Effect.isFailure(Stocking.decodeUnknownEffect({ kind: "Discontinued" }))
      expect(noDay).toBe(true)
    })
  )
})

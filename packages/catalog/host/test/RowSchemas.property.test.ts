/**
 * Checks that each import row schema accepts the rows it generates and that a staged file's head
 * round-trips through the contract's `StagedHeadJson` encoding.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"

import {
  AbandonedBefore,
  ItemInsert,
  ItemsPiece,
  OutcomeInsert,
  OutcomeReason,
  OutcomeRow,
  Part,
  RowNumber,
  UploadInsert
} from "../src/internal/importRows.ts"

const runs = { arbitrary: { runs: 50 } }

/** `schema` generates only values it accepts. */
const generatesOnlyValid: {
  (name: string): <Schema extends S.Top>(schema: Schema) => void
  <Schema extends S.Top>(schema: Schema, name: string): void
} = dual(2, <Schema extends S.Top>(schema: Schema, name: string): void =>
  it.prop(
    name,
    [Arbitrary.schema(schema)],
    ([value]) => {
      assertTrue(S.is(schema)(value))
    },
    runs
  )
)

describe("every row schema generates only valid values", () => {
  generatesOnlyValid(UploadInsert, "UploadInsert")
  generatesOnlyValid(AbandonedBefore, "AbandonedBefore")
  generatesOnlyValid(RowNumber, "RowNumber")
  generatesOnlyValid(Part, "Part")
  generatesOnlyValid(OutcomeReason, "OutcomeReason")
  generatesOnlyValid(OutcomeInsert, "OutcomeInsert")
  generatesOnlyValid(OutcomeRow, "OutcomeRow")
  generatesOnlyValid(ItemInsert, "ItemInsert")
  generatesOnlyValid(ItemsPiece, "ItemsPiece")
  generatesOnlyValid(StagedHeadJson, "StagedHeadJson")
})

describe("the staged head as the store keeps it", () => {
  it.effect("a head written as JSON text reads back as the same head", () =>
    new TestSchema.Asserts(StagedHeadJson).verifyRoundTripEffect(runs.arbitrary)
  )
})

/**
 * The catalog contract's schemas generate only values they accept (schema-first rule SF-7), and the shapes whose
 * wire side must keep its bytes do: a cost is written back as its shortest digits, a row's decision travels as its
 * flags, and a stored suggestion's columns read back as the suggestion that was stored.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { Change, changeFromStored, changeToStored } from "@inventory/catalog-contract/Import/values/Change.value"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import {
  RowDecision,
  RowDecisionFlags,
  decisionFromFlags
} from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { TakeBackState } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { Uom } from "@inventory/catalog-contract/Item/values/Uom.value"
import { UploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import {
  Suggestion,
  storedSuggestion,
  suggestionFromStored,
  suggestionToStored
} from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByModel } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
import { AnsweredBy } from "@inventory/catalog-contract/values/AnsweredBy.value"
import { Category } from "@inventory/catalog-contract/values/Category.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Field, fieldLabels, fields } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { SuggestionId } from "@inventory/catalog-contract/values/SuggestionId.id"
import { UploadKey } from "@inventory/catalog-contract/values/UploadKey.id"

const runs = { arbitrary: { runs: 50 } }
const schemas: Readonly<Record<string, S.Top>> = {
  ImportId,
  ItemId,
  ConfirmId,
  SuggestionId,
  UploadKey,
  RowId,
  Category,
  Uom,
  UnitCost,
  Dimensions,
  Stocking,
  Field,
  StagedCell,
  StagedColumn,
  MappingChoice,
  ColumnMatch,
  UnusedColumn,
  RowDecisionFlags,
  RowDecision,
  SavedDecisions,
  Change,
  Suggestion,
  DecidedBy,
  RowOutcome,
  TakeBackState,
  UploadDiscard,
  ViewChange,
  AnsweredBy
}

describe("every schema generates only valid values", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    it.prop(
      name,
      [Arbitrary.schema(schema)],
      ([value]) => {
        expect(S.is(schema)(value)).toBe(true)
      },
      runs
    )
  }
})

describe("the wire", () => {
  it.effect("a cost is a decimal in code and its shortest digits on the wire", () =>
    Effect.gen(function* () {
      const cost = yield* S.decodeEffect(UnitCost)("012.50")
      const wire = yield* S.encodeEffect(UnitCost)(cost)
      expect(wire).toBe("12.5")
    })
  )

  it.effect("a row's decision travels as its flags and reads back the same", () =>
    Effect.gen(function* () {
      const decided = decisionFromFlags({ accepted: ["unitCost"], out: true })
      const wire = yield* S.encodeEffect(RowDecision)(decided)
      expect(wire).toEqual({ accepted: ["unitCost"], out: true })
      const back = yield* S.decodeEffect(RowDecision)(wire)
      expect(back).toEqual(decided)
    })
  )

  it.effect("a stored suggestion's columns read back as the suggestion, and a change's as the change", () =>
    Effect.gen(function* () {
      const id = yield* S.decodeEffect(SuggestionId)("00000000-0000-4000-8000-000000000001")
      const rowId = yield* S.decodeEffect(RowId)("row-7")
      const suggestion = storedSuggestion({
        id,
        made: {
          kind: "name",
          rowId,
          rowNumber: 7,
          from: "",
          to: "Nylon Coil",
          by: suggestedByModel("test/model"),
          confidence: "medium",
          basis: "Name is empty on row 7."
        }
      })
      const stored = suggestionToStored(suggestion)
      expect([stored.rowId, stored.to, stored.by, stored.model, stored.column]).toEqual([
        O.some("row-7"),
        "Nylon Coil",
        "model",
        O.some("test/model"),
        O.none()
      ])
      expect(suggestionFromStored(stored)).toEqual(O.some(suggestion))
      const change = yield* S.decodeEffect(Change)({ how: "typed", field: "name", from: "", to: "Nylon Coil" })
      expect(changeFromStored(changeToStored(change))).toEqual(change)
    })
  )
})

describe("the fields of an item", () => {
  // A value worked out for each field is worked out in the order of the labels (the review does so, and lists its
  // changes in that order): the labels are written in the order the screens list the fields.
  it("have their labels in the order the screens list them", () => {
    expect(R.keys(fieldLabels)).toEqual(fields)
  })
})

/**
 * The catalog contract's schemas generate only values they accept (schema-first rule SF-7), and the shapes whose
 * wire side must keep its bytes do: a cost is written back as its shortest digits, a row's decision travels as its
 * flags, and a stored suggestion's columns read back as the suggestion that was stored. The Items address reads and
 * writes as the data table kit writes it, and refuses a page, an order or a filter it cannot answer; the keys refuse
 * what is not a key.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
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
  it.effect(
    "a cost is a decimal in code and its shortest digits on the wire",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const cost = yield* S.decodeEffect(UnitCost)("012.50")
      const wire = yield* S.encodeEffect(UnitCost)(cost)
      expect(wire).toBe("12.5")
    })
  )

  it.effect(
    "a row's decision travels as its flags and reads back the same",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decided = decisionFromFlags({ accepted: ["unitCost"], out: true })
      const wire = yield* S.encodeEffect(RowDecision)(decided)
      expect(wire).toEqual({ accepted: ["unitCost"], out: true })
      const back = yield* S.decodeEffect(RowDecision)(wire)
      expect(back).toEqual(decided)
    })
  )

  it.effect(
    "a stored suggestion's columns read back as the suggestion, and a change's as the change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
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

/** The Items address as the data table kit writes it: page 2 of 20, by name, the components only, a search typed. */
const address: ItemQueryParams.Encoded = {
  page: "2",
  perPage: "20",
  sort: '[{"id":"name","desc":false}]',
  filters: '[{"id":"category","value":["components"],"variant":"select","operator":"inArray","filterId":"f1"}]',
  joinOperator: "and",
  search: "m8 washer"
}
/** That address as the server reads it. */
const asked = ItemQueryParams.make({
  page: 2,
  perPage: 20,
  sort: [{ id: "name", desc: false }],
  filters: [{ id: "category", value: ["components"], variant: "select", operator: "inArray", filterId: "f1" }],
  joinOperator: "and",
  search: "m8 washer"
})

const params = new TestSchema.Asserts(ItemQueryParams)

// By cases, never the round trip: a filter whose own name is left out as `undefined` is written as JSON text without
// it, so it reads back with no `filterId` key at all, which is the same filter to the server but not the same value.
describe("the Items address", () => {
  it.effect("reads its digits as numbers and its order and filters from their JSON text", () =>
    params.decoding().succeedEffect(address, asked)
  )

  it.effect("reads an address with no search, as a client older than the search box writes it, as no search", () =>
    params.decoding().succeedEffect(Struct.omit(address, ["search"]), ItemQueryParams.make({ ...asked, search: "" }))
  )

  it.effect("is written as the same address", () => params.encoding().succeedEffect(asked, address))

  it.effect("writes a filter with no name of its own without one", () =>
    params.encoding().succeedEffect(
      ItemQueryParams.make({
        ...asked,
        filters: [
          { id: "category", value: ["components"], variant: "select", operator: "inArray", filterId: undefined }
        ]
      }),
      { ...address, filters: '[{"id":"category","value":["components"],"variant":"select","operator":"inArray"}]' }
    )
  )

  it.effect.each([
    { refused: "page 0", input: { ...address, page: "0" } },
    { refused: "a page that is not whole", input: { ...address, page: "1.5" } },
    { refused: "a page that is not digits", input: { ...address, page: "two" } },
    { refused: "51 rows a page", input: { ...address, perPage: "51" } },
    { refused: "an order that is not JSON", input: { ...address, sort: "name" } },
    {
      refused: "an order by a column that cannot be sorted",
      input: { ...address, sort: '[{"id":"tags","desc":false}]' }
    },
    { refused: "filters that are not JSON", input: { ...address, filters: "category=components" } },
    { refused: "a join that is neither and nor or", input: { ...address, joinOperator: "xor" } }
  ])("refuses an address with $refused", ({ input }) => S.decodeUnknownEffect(ItemQueryParams)(input).pipe(Effect.flip))
})

describe("the keys", () => {
  it.effect.each([
    { refused: "a row id of row 0", key: RowId, input: "row-0" },
    { refused: "a row id with a leading zero", key: RowId, input: "row-07" },
    { refused: "a row id of part 0", key: RowId, input: "row-7.0" },
    { refused: "a row id with no row", key: RowId, input: "row-" },
    { refused: "an empty upload key", key: UploadKey, input: "" },
    { refused: "an upload key of 65 characters", key: UploadKey, input: Str.repeat(65)("k") },
    { refused: "an item id that is no UUID", key: ItemId, input: "item-7" },
    { refused: "an item id that is a version 1 UUID", key: ItemId, input: "00000000-0000-1000-8000-000000000001" }
  ])("refuse $refused", ({ key, input }) => S.decodeEffect(key)(input).pipe(Effect.flip))

  it.effect.each([
    { kept: "a row id", key: RowId, input: "row-7" },
    { kept: "a row id with its part", key: RowId, input: "row-8.2" },
    { kept: "an upload key of 64 characters", key: UploadKey, input: Str.repeat(64)("k") },
    { kept: "an item id", key: ItemId, input: "bd396c6e-2445-4c71-a4da-fbf509369ee5" }
  ])("read $kept as itself", ({ key, input }) => new TestSchema.Asserts(key).decoding().succeedEffect(input))
})

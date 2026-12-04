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
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as HttpApi from "effect/http-api/HttpApi"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as TestSchema from "effect/testing/TestSchema"

import { ViewRequest } from "@inventory/catalog-contract/Assistant/View.payload"
import { CatalogColumn } from "@inventory/catalog-contract/Assistant/values/CatalogColumn.value"
import { Text, ViewChange } from "@inventory/catalog-contract/Assistant/values/ViewChange.value"
import { ViewCommand } from "@inventory/catalog-contract/Assistant/values/ViewCommand.value"
import { ViewOperator } from "@inventory/catalog-contract/Assistant/values/ViewOperator.value"
import { ImportsApi, ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"
import { Change, changeFromStored, changeToStored } from "@inventory/catalog-contract/Import/values/Change.value"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import {
  RowDecision,
  RowDecisionFlags,
  decisionFromFlags
} from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { TakeBackState } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { FilterOperator } from "@inventory/catalog-contract/Item/values/FilterOperator.value"
import { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { UnitCost, decimalUnits, unitsToDecimal } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { Uom } from "@inventory/catalog-contract/Item/values/Uom.value"
import { UploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import {
  Suggestion,
  storedSuggestion,
  suggestionFits,
  suggestionFromStored,
  suggestionToStored
} from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { suggestedByModel, suggestedByRule } from "@inventory/catalog-contract/Suggestion/values/SuggestionBy.value"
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
  it("ImportStatus", () => {
    new TestSchema.Asserts(ImportStatus).arbitrary().verifyGeneration(runs.arbitrary)
  })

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
  for (const [name, codec] of [
    ["ImportId", ImportId],
    ["ItemId", ItemId]
  ] as const) {
    it.effect(
      `${name} accepts a version 4 UUID and refuses other UUID forms`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ImportId | ItemId> {
        const decoding = new TestSchema.Asserts(codec).decoding()
        const v4 = "550e8400-e29b-41d4-a716-446655440000"
        yield* decoding.succeedEffect(v4, codec.make(v4))
        for (const refused of [
          "f81d4fae-7dec-11d0-a765-00a0c91e6bf6",
          "00000000-0000-0000-0000-000000000000",
          "ffffffff-ffff-ffff-ffff-ffffffffffff"
        ]) {
          yield* Effect.flip(decoding.decodeUnknownEffect(refused))
        }
      })
    )
  }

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
          kind: "Name",
          rowId,
          rowNumber: 7,
          from: "",
          to: "Nylon Coil",
          by: suggestedByModel("test/model"),
          confidence: "Medium",
          basis: ProposalEvidence.cases.Legacy.make({ text: "Name is empty on row 7." })
        }
      })
      const stored = suggestionToStored(suggestion)
      expect([stored.rowId, stored.to, stored.by, stored.model, stored.column]).toEqual([
        O.some("row-7"),
        "Nylon Coil",
        "Model",
        O.some("test/model"),
        O.none()
      ])
      assertSome(suggestionFromStored(stored), suggestion)
      const change = yield* S.decodeEffect(Change)({ how: "Typed", field: "name", from: "", to: "Nylon Coil" })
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

describe("the SKU used for matching", () => {
  it("ignores casing and whitespace and keeps a hyphen significant", () => {
    expect(skuKey({ sku: " shh- 9574\t" })).toBe("SHH-9574")
    expect(skuKey({ sku: "SHH-9574" })).toBe("SHH-9574")
    expect(skuKey({ sku: "SHH9574" })).toBe("SHH9574")
  })
})

describe("a stored suggestion", () => {
  const id = SuggestionId.make("00000000-0000-4000-8000-000000000001")
  const rowId = RowId.make("row-7")

  it("round-trips rule attribution and a column at index zero, and drops incomplete rows", () => {
    const provenance = {
      by: suggestedByRule,
      confidence: "Low",
      basis: ProposalEvidence.cases.Legacy.make({ text: "The file suggests a category." })
    } as const
    const category = storedSuggestion({
      id,
      made: { ...provenance, kind: "Category", rowId, rowNumber: 7, from: "coils", to: "components" }
    })
    const categoryRow = suggestionToStored(category)
    expect(categoryRow).toMatchObject({
      kind: "Category",
      field: "category",
      by: "Rule",
      model: O.none(),
      rowId: O.some(rowId),
      rowNumber: O.some(7),
      from: "coils",
      to: "components",
      column: O.none()
    })
    assertSome(suggestionFromStored(categoryRow), category)
    assertNone(suggestionFromStored({ ...categoryRow, rowId: O.none() }))
    assertNone(suggestionFromStored({ ...categoryRow, rowNumber: O.none() }))
    assertSome(suggestionFromStored({ ...categoryRow, by: "Model" }), category)
    assertSome(suggestionFromStored({ ...categoryRow, by: "Model", model: O.some("") }), category)

    const column = storedSuggestion({
      id,
      made: { ...provenance, kind: "Column", field: "sku", column: 0, heading: "Part code" }
    })
    const columnRow = suggestionToStored(column)
    expect(columnRow).toMatchObject({
      kind: "Column",
      field: "sku",
      by: "Rule",
      model: O.none(),
      rowId: O.none(),
      rowNumber: O.none(),
      from: "",
      to: "Part code",
      column: O.some(0)
    })
    assertSome(suggestionFromStored(columnRow), column)
    assertNone(suggestionFromStored({ ...columnRow, column: O.none() }))
  })

  it("still fits only when the row needs the proposed name or category", () => {
    const FileCells = S.Record(Field, S.String)
    const file = FileCells.make({
      sku: "AB-3",
      name: "",
      description: "Nylon coil",
      category: "",
      uom: "",
      unitCost: "",
      quantityOnHand: "",
      reorderPoint: "",
      isActive: "",
      lotTracked: "",
      tags: "",
      firstReceivedOn: "",
      discontinuedOn: "",
      dimensions: "",
      vendors: ""
    })
    const name = { kind: "Name", to: "Nylon Coil", file } as const
    expect(suggestionFits(name)).toBe(true)
    expect(suggestionFits({ ...name, file: FileCells.make({ ...file, name: "   " }) })).toBe(true)
    expect(suggestionFits({ ...name, file: FileCells.make({ ...file, name: "Existing coil" }) })).toBe(false)
    expect(suggestionFits({ ...name, to: " Nylon Coil " })).toBe(false)
    expect(suggestionFits({ ...name, to: Str.repeat(121)("x") })).toBe(false)

    const category = {
      kind: "Category",
      to: "Components",
      file: FileCells.make({ ...file, category: "coils" })
    } as const
    expect(suggestionFits(category)).toBe(true)
    expect(suggestionFits({ ...category, to: "coils" })).toBe(false)
    expect(suggestionFits({ ...category, file: FileCells.make({ ...file, category: "supplies" }) })).toBe(false)
    expect(suggestionFits({ ...name, kind: "Column" })).toBe(false)
  })
})

describe("a table assistant command", () => {
  it("generates commands with and without a note", () => {
    new TestSchema.Asserts(ViewCommand).arbitrary().verifyGeneration()
  })

  it.effect(
    "uses an optional note in memory and keeps the model's required text field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ViewCommand> {
      const asserts = new TestSchema.Asserts(ViewCommand)
      const noNote = { changes: [], cannot: "" }
      const note = { changes: [], cannot: " " }
      const absent = ViewCommand.make({ changes: [], cannot: O.none() })
      const present = ViewCommand.make({ changes: [], cannot: O.some(note.cannot) })
      yield* asserts.decoding().succeedEffect(noNote, absent)
      yield* asserts.decoding().succeedEffect(note, present)
      yield* asserts.encoding().succeedEffect(absent, noNote)
      yield* asserts.encoding().succeedEffect(present, note)
      const modelDocument = S.toJsonSchemaDocument(
        S.Struct({
          changes: S.Array(ViewChange).check(S.isMaxLength(12)),
          cannot: Text(300).annotateKey({
            description:
              "In one plain sentence, what the person asked that these changes cannot do (a column the table does not have, grouping, charts, changing data). Empty when everything was done"
          })
        }).annotate({
          identifier: "@inventory/catalog-contract/ViewCommand",
          description: "The changes to make to the table's view, and what was asked that they cannot do"
        })
      )
      expect(S.toJsonSchemaDocument(ViewCommand)).toEqual(modelDocument)
    })
  )

  it.effect(
    "accepts 12 changes and refuses a thirteenth at changes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ViewCommand> {
      const change = ViewChange.cases.Search.make({ text: "steel" })
      const wire = { changes: A.replicate(change, 12), cannot: "" }
      const decoding = new TestSchema.Asserts(ViewCommand).decoding()
      yield* decoding.succeedEffect(wire, ViewCommand.make({ ...wire, cannot: O.none() }))

      const issue = yield* Effect.flip(decoding.decodeUnknownEffect({ ...wire, changes: [...wire.changes, change] }))
      expect(A.map(SchemaIssue.makeFormatterStandardSchemaV1()(issue).issues, (entry) => entry.path)).toEqual([
        ["changes"]
      ])
    })
  )
})

describe("stored change provenance", () => {
  it.effect(
    "accepts rule and model as proposal sources and refuses person at source",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Change> {
      const proposal = {
        how: "AcceptedProposal",
        field: "uom",
        from: "bx",
        to: "BX",
        basis: ProposalEvidence.cases.Legacy.make({ text: "The unit is written as BX." })
      } as const
      const decoding = new TestSchema.Asserts(Change.cases.AcceptedProposal).decoding()
      for (const source of ["Rule", "Model"] as const) {
        const wire = { ...proposal, source }
        yield* decoding.succeedEffect(wire, Change.cases.AcceptedProposal.make({ ...wire, confidence: O.none() }))
      }

      const issue = yield* Effect.flip(decoding.decodeUnknownEffect({ ...proposal, source: "person" }))
      expect(A.map(SchemaIssue.makeFormatterStandardSchemaV1()(issue).issues, (entry) => entry.path)).toEqual([
        ["source"]
      ])
    })
  )

  it("records who proposed and who decided, and reads legacy missing evidence", () => {
    const fields = {
      field: "uom",
      from: "bx",
      to: "BX",
      basis: ProposalEvidence.cases.Legacy.make({ text: "The unit is written as BX." }),
      confidence: O.some("High" as const)
    } as const
    const applied = Change.cases.AppliedByRule.make(fields)
    const rule = Change.cases.AcceptedProposal.make({ ...fields, source: "Rule" })
    const model = Change.cases.AcceptedProposal.make({ ...fields, source: "Model" })
    const typed = Change.cases.Typed.make({ field: fields.field, from: fields.from, to: fields.to })
    const typedRow = changeToStored(typed)
    expect(typedRow).toMatchObject({
      how: "Typed",
      source: "Person",
      decidedBy: "Person",
      basis: O.none(),
      confidence: O.none()
    })
    expect(changeFromStored(typedRow)).toEqual(typed)
    const appliedRow = changeToStored(applied)
    const ruleRow = changeToStored(rule)
    const modelRow = changeToStored(model)
    const evidence = { basis: O.some(fields.basis), confidence: O.some("High") }
    expect(appliedRow).toMatchObject({ ...evidence, how: "AppliedByRule", source: "Rule", decidedBy: "Rule" })
    expect(ruleRow).toMatchObject({ ...evidence, how: "AcceptedProposal", source: "Rule", decidedBy: "Person" })
    expect(modelRow).toMatchObject({ ...evidence, how: "AcceptedProposal", source: "Model", decidedBy: "Person" })
    expect(changeFromStored(appliedRow)).toEqual(applied)
    expect(changeFromStored(ruleRow)).toEqual(rule)
    expect(changeFromStored(modelRow)).toEqual(model)
    expect(changeFromStored({ ...modelRow, basis: O.none(), confidence: O.none() })).toEqual(
      Change.cases.AcceptedProposal.make({
        ...fields,
        source: "Model",
        basis: ProposalEvidence.cases.Legacy.make({ text: "" }),
        confidence: O.none()
      })
    )
  })
})

describe("the published decide response", () => {
  it.effect(
    "defaults an older response and preserves a current conflict with no stored decision",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpApiEndpoint.Errors<typeof ImportsApi.endpoints.decide> | HttpClientError.HttpClientError | S.SchemaError
    > {
      const decode = HttpApiClient.decodeResponse(HttpApi.make("decideTest").add(ImportsApi), {
        group: "imports",
        endpoint: "decide"
      })
      const request = HttpClientRequest.put("/imports/550e8400-e29b-41d4-a716-446655440000/decisions")
      const older = yield* decode(
        HttpClientResponse.fromWeb(request, new Response('{"revision":7,"changed":false,"notApplied":[]}'))
      )
      expect(older.decidedSince).toEqual([])
      const current = yield* decode(
        HttpClientResponse.fromWeb(
          request,
          new Response(
            '{"revision":8,"changed":false,"notApplied":[],"decidedSince":[{"rowId":"row-7","theirs":null}]}'
          )
        )
      )
      expect(current.decidedSince).toEqual([{ rowId: "row-7", theirs: O.none() }])
    })
  )
})

describe("a decision invalidated by a rematch", () => {
  it.effect(
    "defaults an older response to accept and preserves an explicit undo",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = new TestSchema.Asserts(StaleAccept).decoding()
      const legacy = { rowId: RowId.make("row-7"), field: Field.make("unitCost") }
      yield* decoding.succeedEffect(legacy, StaleAccept.make({ ...legacy, kind: "Accept" }))
      const undo = { ...legacy, kind: "Undo" } as const
      yield* decoding.succeedEffect(undo, StaleAccept.make(undo))
    })
  )
})

describe("the table assistant request", () => {
  it.effect(
    "drops surrounding spaces before applying both prompt bounds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ViewRequest> {
      const asserts = new TestSchema.Asserts(ViewRequest)
      const decoding = asserts.decoding()
      const input = {
        table: "Items",
        columns: [
          CatalogColumn.make({
            id: "name",
            label: "Name",
            type: "Text",
            sortable: true,
            hideable: true,
            operators: ["iLike"],
            values: []
          })
        ],
        searchable: true
      }
      const prompt = Str.repeat(300)("x")
      const request = ViewRequest.make({ ...input, prompt })
      yield* decoding.succeedEffect({ ...input, prompt: `  ${prompt}  ` }, request)
      const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1()
      for (const invalid of ["   ", `  ${prompt}x  `]) {
        const issue = yield* Effect.flip(decoding.decodeUnknownEffect({ ...input, prompt: invalid }))
        expect(A.map(formatIssue(issue).issues, (entry) => entry.path)).toEqual([["prompt"]])
      }
      yield* asserts.encoding().succeedEffect(request, { ...input, prompt })
    })
  )

  it("leaves the table's between operator out of the assistant vocabulary", () => {
    expect(S.is(FilterOperator)("isBetween")).toBe(true)
    expect(S.is(ViewOperator)("isBetween")).toBe(false)
  })
})

describe("the Items GET query", () => {
  it.effect(
    "decodes paging, preserves sort precedence, and points refusals to the query field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ItemQueryParams> {
      const decoding = new TestSchema.Asserts(ItemQueryParams).decoding()
      const input = {
        page: "2",
        perPage: "20",
        sort: '[{"id":"name","desc":false},{"id":"sku","desc":true}]',
        filters: '[{"id":"name","value":"steel","variant":"text","operator":"iLike"}]',
        joinOperator: "and"
      }
      yield* decoding.succeedEffect(
        input,
        ItemQueryParams.make({
          page: 2,
          perPage: 20,
          sort: [
            { id: "name", desc: false },
            { id: "sku", desc: true }
          ],
          filters: [{ id: "name", value: "steel", variant: "text", operator: "iLike" }],
          joinOperator: "and",
          search: ""
        })
      )
      const formatIssue = SchemaIssue.makeFormatterStandardSchemaV1()
      for (const [field, invalid, path] of [
        ["page", "0", ["page"]],
        ["page", "100001", ["page"]],
        ["perPage", "0", ["perPage"]],
        ["perPage", "51", ["perPage"]],
        ["sort", "[", ["sort"]],
        ["filters", '[{"id":"unknown","value":"steel","variant":"text","operator":"iLike"}]', ["filters", 0, "id"]]
      ] as const) {
        const issue = yield* Effect.flip(decoding.decodeUnknownEffect({ ...input, [field]: invalid }))
        expect(A.map(formatIssue(issue).issues, (entry) => entry.path)).toEqual([path])
      }
    })
  )
})

describe("exact cost totals", () => {
  it.effect(
    "keeps four fractional digits through integer multiplication and formats whole dollars with cents",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decode = S.decodeEffect(UnitCost)
      for (const [digits, units, text] of [
        ["0", 0n, "0.00"],
        ["12.50", 125_000n, "12.50"],
        ["0.1234", 1_234n, "0.1234"],
        ["999999999999.9876", 9_999_999_999_999_876n, "999999999999.9876"]
      ] as const) {
        const cost = yield* decode(digits)
        expect(decimalUnits(cost)).toBe(units)
        expect(unitsToDecimal(units)).toBe(text)
      }
      const cost = yield* decode("0.1234")
      expect(unitsToDecimal(decimalUnits(cost) * 3n)).toBe("0.3702")
      expect(unitsToDecimal(120_000n)).toBe("12.00")
    })
  )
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
    // Read as a number these are 16, 100 and 2: a link written so would open another page than it says.
    { refused: "a page in hexadecimal", input: { ...address, page: "0x10" } },
    { refused: "a page with an exponent", input: { ...address, page: "1e2" } },
    { refused: "a page with a decimal point", input: { ...address, page: "2.0000000000000001" } },
    { refused: "a page with a sign", input: { ...address, page: "+2" } },
    { refused: "a page with a space", input: { ...address, page: " 2" } },
    { refused: "rows a page with an exponent", input: { ...address, perPage: "2e1" } },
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

import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { Affix } from "../core/ValueFormat/index.ts"
import { FlagWords, FormatParameters } from "./FormatChoice.ts"
import {
  CellName,
  ColumnDefinition,
  ColumnDrawing,
  ColumnOpening,
  DefinitionNote,
  DefinitionProblem,
  DerivationName,
  DerivedProperty,
  OfferRemovals,
  OpeningPart,
  TableDefinition,
  TableOpening
} from "./TableDefinition.ts"

// The Items definition of report 10, section 2, as JSON, with every key that differs from its default. The range
// filters are not in it: where they are said is open.
const itemsJson = {
  objectType: "@inventory/catalog-contract/StoredItem",
  keep: { _tag: "Address", prefix: "" },
  derived: [
    { property: "isActive", derivation: "ItemIsActive" },
    { property: "discontinuedOn", derivation: "ItemDiscontinuedOn" }
  ],
  columns: [
    { property: "name", label: "Name", opening: { width: 200 } },
    { property: "sku", label: "SKU", drawing: { _tag: "Cell", name: "Code" }, opening: { width: 104 } },
    { property: "category", label: "Category", opening: { width: 136, listed: true } },
    { property: "uom", label: "UoM", opening: { width: 84, filterKind: "Select", listed: true } },
    {
      property: "unitCost",
      label: "Unit cost",
      parameters: { currency: { type: "Constant", value: "USD" } },
      opening: { width: 104 }
    },
    {
      property: "quantityOnHand",
      label: "Qty on hand",
      drawing: {
        _tag: "Format",
        rule: {
          type: "Number",
          format: {
            type: "CustomUnit",
            baseFormatOptions: { maximumFractionDigits: 20 },
            unit: { type: "PropertyType", propertyApiName: "uom" }
          }
        }
      },
      parameters: { unit: { type: "PropertyType", propertyApiName: "uom" } },
      opening: { width: 136 }
    },
    {
      property: "reorderPoint",
      label: "Reorder point",
      drawing: {
        _tag: "Format",
        rule: {
          type: "Number",
          format: {
            type: "CustomUnit",
            baseFormatOptions: { maximumFractionDigits: 20 },
            unit: { type: "PropertyType", propertyApiName: "uom" }
          }
        }
      },
      parameters: { unit: { type: "PropertyType", propertyApiName: "uom" } },
      opening: { width: 116, stepsAside: 7 }
    },
    {
      property: "isActive",
      label: "Active",
      parameters: { flagWords: { valueIfTrue: "Active", valueIfFalse: "Inactive" } },
      opening: { width: 98, stepsAside: 8, plainHeading: true, filterKind: "Select", listed: true }
    },
    {
      property: "lotTracked",
      label: "Lot tracked",
      parameters: { flagWords: { valueIfTrue: "Lot tracked", valueIfFalse: "Not tracked" } },
      opening: { width: 122, stepsAside: 5, plainHeading: true, filterKind: "Select", listed: true }
    },
    {
      property: "tags",
      label: "Tags",
      drawing: { _tag: "Cell", name: "CommaList" },
      opening: { width: 150, stepsAside: 3, plainHeading: true, listed: true }
    },
    { property: "firstReceivedOn", label: "First received", opening: { width: 124, stepsAside: 6 } },
    { property: "discontinuedOn", label: "Discontinued", opening: { width: 124, stepsAside: 4, plainHeading: true } },
    { property: "dimensions", label: "Dimensions", opening: { width: 176, stepsAside: 2, plainHeading: true } },
    {
      property: "vendors",
      label: "Vendors",
      drawing: { _tag: "Cell", name: "VendorNames" },
      opening: { width: 232, stepsAside: 9, plainHeading: true }
    },
    {
      property: "createdAt",
      label: "Added",
      drawing: { _tag: "Cell", name: "AddedBy" },
      opening: { width: 180, stepsAside: 1 }
    }
  ],
  opening: {
    order: [{ property: "sku", direction: "Asc" }],
    quickFacets: ["category", "uom"],
    alwaysShown: ["name"]
  }
}

const decode = S.decodeUnknownResult(TableDefinition, { errors: "all", onExcessProperty: "error" })

// One copy of the Items definition with one part changed.
const withColumns = (columns: ReadonlyArray<unknown>) => ({ ...itemsJson, columns })

describe("a table's definition as a schema", () => {
  it.each([
    ["CellName", CellName],
    ["DerivationName", DerivationName],
    ["ColumnDrawing", ColumnDrawing],
    ["OfferRemovals", OfferRemovals],
    ["ColumnOpening", ColumnOpening],
    ["ColumnDefinition", ColumnDefinition],
    ["DerivedProperty", DerivedProperty],
    ["TableOpening", TableOpening],
    ["OpeningPart", OpeningPart],
    ["DefinitionProblem", DefinitionProblem],
    ["DefinitionNote", DefinitionNote],
    ["FormatParameters", FormatParameters]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 50 })
  })

  // Each column once and each derived property once are steered while generating (`uniqueBy`); that the opening
  // names only columns cannot be, so about one generated definition in twenty passes it (nearly all with an empty
  // opening), and twenty runs are asked with the discards raised; the next property covers openings that name columns.
  it("TableDefinition generates only valid values", () => {
    new TestSchema.Asserts(TableDefinition).arbitrary().verifyGeneration({ runs: 20, maxDiscards: 5000 })
  })

  it.effect("encodes and decodes a definition back to itself", () =>
    new TestSchema.Asserts(TableDefinition).verifyRoundTripEffect({ runs: 20, maxDiscards: 5000 })
  )

  it.effect(
    "accepts any columns with an opening that names them, and encodes and decodes it back to itself",
    Effect.fnUntraced(function* () {
      const columnsSchema = TableDefinition.fields.columns
      const equivalent = S.toEquivalence(TableDefinition)
      // Any columns, encoded, with an opening that sorts by the first, quick-filters the first two and always shows
      // the last; decoded, then encoded and decoded again to the same definition.
      const roundTrips = (columns: typeof columnsSchema.Type) =>
        Result.flatMap(S.encodeResult(columnsSchema)(columns), (encoded) => {
          const names = A.map(columns, (column) => column.property)
          return Result.flatMap(
            decode({
              objectType: "@inventory/scratchpad/EveryTypeRow",
              columns: encoded,
              opening: {
                order: [{ property: names[0], direction: "Desc" }],
                quickFacets: A.take(names, 2),
                alwaysShown: A.takeRight(names, 1)
              }
            }),
            (definition) =>
              Result.map(
                Result.flatMap(S.encodeResult(TableDefinition)(definition), decode),
                (back) => equivalent(back, definition) && A.isReadonlyArrayNonEmpty(back.opening.quickFacets)
              )
          )
        })
      const result = yield* Arbitrary.checkEffect(
        Arbitrary.schema(columnsSchema),
        (columns) => Result.getOrElse(roundTrips(columns), () => false),
        { runs: 50 }
      )
      expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
    })
  )

  it.effect("encodes and decodes a problem back to itself", () =>
    new TestSchema.Asserts(DefinitionProblem).verifyRoundTripEffect({ runs: 50 })
  )

  it("reads the Items definition of the report, with the defaults where a key is left out", () => {
    expect(
      Result.map(decode(itemsJson), (definition) => {
        const [name, sku, , , , quantity, , active] = definition.columns
        return [
          definition.columns.length,
          definition.keep._tag,
          A.map(definition.derived, (entry) => entry.derivation),
          name.label,
          name.drawing._tag,
          name.opening.width,
          name.opening.stepsAside,
          name.opening.pin,
          name.opening.plainHeading,
          name.opening.filterKind,
          name.parameters.patterns,
          name.without.filters,
          sku !== undefined && ColumnDrawing.guards.Cell(sku.drawing) ? sku.drawing.name : "not a cell",
          quantity?.drawing._tag,
          active?.opening.filterKind,
          active?.opening.plainHeading,
          active?.opening.listed,
          definition.opening.quickFacets,
          definition.opening.alwaysShown
        ]
      })
    ).toEqual(
      Result.succeed([
        15,
        "Address",
        ["ItemIsActive", "ItemDiscontinuedOn"],
        O.some("Name"),
        "ByType",
        O.some(200),
        O.none(),
        "None",
        false,
        O.none(),
        [],
        [],
        "Code",
        "Format",
        O.some("Select"),
        true,
        true,
        ["category", "uom"],
        ["name"]
      ])
    )
  })

  it("reads the least definition, one column, with every default", () => {
    const decoded = decode({ objectType: "@inventory/scratchpad/EveryTypeRow", columns: [{ property: "string" }] })
    expect(
      Result.map(decoded, (definition) => [
        definition.keep._tag,
        definition.derived,
        definition.opening.order,
        definition.columns[0].drawing._tag,
        definition.columns[0].label
      ])
    ).toEqual(Result.succeed(["Local", [], [], "ByType", O.none()]))
  })

  it("refuses a key it does not know, and a cell and a format given together", () => {
    expect([
      Result.isFailure(decode({ ...itemsJson, version: 1 })),
      Result.isFailure(
        decode(withColumns([{ property: "name", opening: { widht: 200 } }]))
      ),
      Result.isFailure(
        decode(
          withColumns([
            { property: "sku", drawing: { _tag: "Cell", name: "Code", rule: { type: "Number", format: { type: "Standard" } } } }
          ])
        )
      ),
      Result.isFailure(decode(withColumns([{ property: "sku", drawing: { _tag: "Cell", name: "code" } }])))
    ]).toEqual([true, true, true, true])
  })

  it("refuses a column shown twice, a property derived twice, an opening naming no column and two columns at one place", () => {
    const twice = withColumns([...itemsJson.columns, { property: "sku" }])
    const derivedTwice = { ...itemsJson, derived: [...itemsJson.derived, { property: "isActive", derivation: "Other" }] }
    const orderedByNothing = { ...itemsJson, opening: { ...itemsJson.opening, order: [{ property: "colour" }] } }
    const quickOnNothing = { ...itemsJson, opening: { ...itemsJson.opening, quickFacets: ["colour"] } }
    const shownNothing = { ...itemsJson, opening: { ...itemsJson.opening, alwaysShown: ["colour"] } }
    const onePlace = withColumns([
      { property: "name", opening: { stepsAside: 2 } },
      { property: "sku", opening: { stepsAside: 2 } }
    ])
    const noColumns = withColumns([])
    expect(
      A.map([twice, derivedTwice, orderedByNothing, quickOnNothing, shownNothing, onePlace, noColumns], (input) =>
        Result.isFailure(decode(input))
      )
    ).toEqual([true, true, true, true, true, true, true])
    // Not refused: columns with no place, beside one with a place.
    expect(
      Result.isSuccess(
        decode({
          objectType: "@inventory/scratchpad/EveryTypeRow",
          columns: [{ property: "name" }, { property: "sku" }, { property: "tags", opening: { stepsAside: 1 } }]
        })
      )
    ).toBe(true)
  })

  it("says each refusal as one NotADefinition problem, every issue in its words", () => {
    const refused = decode({ ...itemsJson, version: 1, columns: [{ property: "name" }, { property: "name" }] })
    const problem = Result.match(refused, {
      onFailure: (error) => DefinitionProblem.cases.NotADefinition.make({ issue: error.message }),
      onSuccess: () => DefinitionProblem.cases.NotADefinition.make({ issue: "" })
    })
    expect(DefinitionProblem.guards.NotADefinition(problem)).toBe(true)
    expect(problem.issue.length > 0).toBe(true)
    expect(S.encodeUnknownResult(DefinitionProblem)(problem)).toEqual(
      Result.succeed({ _tag: "NotADefinition", issue: problem.issue })
    )
  })

  it("keeps a problem whose derivation is none with the key left out", () => {
    const problem = DefinitionProblem.cases.DerivedDiffers.make({
      property: PropertyApiName.make("isActive"),
      said: O.some(DerivationName.make("ItemIsActive")),
      applied: O.none()
    })
    expect(S.encodeUnknownResult(DefinitionProblem)(problem)).toEqual(
      Result.succeed({ _tag: "DerivedDiffers", property: "isActive", said: "ItemIsActive" })
    )
  })

  it("keeps each class's own type on the fields that hold one", () => {
    expectTypeOf<TableDefinition["opening"]>().toEqualTypeOf<TableOpening>()
    expectTypeOf<TableDefinition["derived"]>().toEqualTypeOf<ReadonlyArray<DerivedProperty>>()
    expectTypeOf<ColumnDefinition["opening"]>().toEqualTypeOf<ColumnOpening>()
    expectTypeOf<ColumnDefinition["drawing"]>().toEqualTypeOf<ColumnDrawing>()
    expectTypeOf<ColumnDefinition["without"]>().toEqualTypeOf<OfferRemovals>()
    expectTypeOf<ColumnDefinition["parameters"]>().toEqualTypeOf<FormatParameters>()
    expectTypeOf<FormatParameters["flagWords"]>().toEqualTypeOf<O.Option<FlagWords>>()
    expectTypeOf<FormatParameters["affix"]>().toEqualTypeOf<O.Option<Affix>>()
  })

  it("decodes a format's parameters with no patterns written", () => {
    expect(
      Result.map(S.decodeResult(FormatParameters)({ unit: { type: "Constant", value: "BX" } }), (parameters) => [
        parameters.patterns,
        O.isSome(parameters.unit)
      ])
    ).toEqual(Result.succeed([[], true]))
  })
})

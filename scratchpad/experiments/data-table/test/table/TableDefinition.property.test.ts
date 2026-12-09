import { describe, expect, expectTypeOf, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestSchema from "effect/testing/TestSchema"

import { PropertyApiName } from "../../core/Identifier/Identifier.model.ts"
import { PropertyOrdering } from "../../core/Ordering/Ordering.model.ts"
import { Affix } from "../../core/ValueFormat/index.ts"
import { $I } from "../../internal/identity.ts"
import { FlagWords, FormatParameters } from "../../table/FormatChoice.ts"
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
  TableDefinition,
  TableOpening
} from "../../table/TableDefinition.ts"
import { itemsDefinitionJson as itemsJson } from "./TableDefinition.fixture.ts"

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
    ["DefinitionProblem", DefinitionProblem],
    ["DefinitionNote", DefinitionNote],
    ["FormatParameters", FormatParameters]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 50 })
  })

  it.effect(
    "generates definitions with valid opening names and round-trips them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const { objectType, keep, derived, columns } = TableDefinition.fields
      class DefinitionParts extends S.Opaque<DefinitionParts, { readonly brand: unique symbol }>()(
        S.Struct({ objectType, keep, derived, columns }).pipe(
          $I.annotate("DefinitionParts", { description: "The input fields generated for a table definition" })
        )
      ) {}
      const equivalent = S.toEquivalence(TableDefinition)
      const isDefinition = S.is(TableDefinition)
      const result = yield* Arbitrary.checkEffect(
        Arbitrary.schema(DefinitionParts),
        (generated) => {
          const names = A.map(generated.columns, (column) => column.property)
          // The opening's names depend on the generated columns, so construct it from those columns.
          const definition = TableDefinition.make(
            Struct.assign(generated, {
              opening: TableOpening.make({
                order: [PropertyOrdering.make({ property: names[0], direction: O.some("Desc") })],
                quickFacets: A.take(names, 2),
                rangeFilters: A.reverse(A.take(names, 2)),
                alwaysShown: A.takeRight(
                  A.map(
                    A.filter(generated.columns, (column) => O.isNone(column.opening.stepsAside)),
                    (column) => column.property
                  ),
                  1
                )
              })
            })
          )
          return (
            isDefinition(definition) &&
            S.encodeResult(TableDefinition)(definition).pipe(
              Result.flatMap(decode),
              Result.match({
                onFailure: () => false,
                onSuccess: (back) => equivalent(back, definition)
              })
            )
          )
        },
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
          ColumnDrawing.guards.Cell(sku?.drawing) && sku.drawing.name,
          quantity?.drawing._tag,
          active?.opening.filterKind,
          active?.opening.plainHeading,
          active?.opening.listed,
          definition.opening.quickFacets,
          definition.opening.rangeFilters,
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
        ["quantityOnHand", "unitCost", "firstReceivedOn"],
        ["name"]
      ])
    )
  })

  it("reads the least definition, one column, with every default", () => {
    const decoded = decode({
      objectType: "@inventory/scratchpad/EveryTypeRow",
      columns: [{ property: "string", access: "Reads" }]
    })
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

  it("refuses a column that does not say whether it edits: an authority is never assumed", () => {
    const silent = decode({ objectType: "@inventory/scratchpad/EveryTypeRow", columns: [{ property: "string" }] })
    const unknown = decode({
      objectType: "@inventory/scratchpad/EveryTypeRow",
      columns: [{ property: "string", access: "Maybe" }]
    })
    expect([Result.isFailure(silent), Result.isFailure(unknown)]).toEqual([true, true])
  })

  it("refuses a key it does not know, and a cell and a format given together", () => {
    const cell = ColumnDrawing.cases.Cell.make({ name: CellName.make("Code") })
    expect([
      Result.isFailure(decode({ ...itemsJson, version: 1 })),
      Result.isFailure(decode(withColumns([{ property: "name", opening: { widht: 200 } }]))),
      Result.isFailure(
        decode(
          withColumns([
            {
              property: "sku",
              drawing: { ...cell, rule: { type: "Number", format: { type: "Standard" } } }
            }
          ])
        )
      ),
      Result.isFailure(decode(withColumns([{ property: "sku", drawing: { ...cell, name: "code" } }])))
    ]).toEqual([true, true, true, true])
  })

  it("refuses a column shown twice, a property derived twice, an opening naming no column and two columns at one place", () => {
    const twice = withColumns([...itemsJson.columns, { property: "sku" }])
    const derivedTwice = {
      ...itemsJson,
      derived: [...itemsJson.derived, { property: "isActive", derivation: "Other" }]
    }
    const orderedByNothing = { ...itemsJson, opening: { ...itemsJson.opening, order: [{ property: "colour" }] } }
    const quickOnNothing = { ...itemsJson, opening: { ...itemsJson.opening, quickFacets: ["colour"] } }
    const rangeOnNothing = { ...itemsJson, opening: { ...itemsJson.opening, rangeFilters: ["colour"] } }
    const rangeTwice = { ...itemsJson, opening: { ...itemsJson.opening, rangeFilters: ["unitCost", "unitCost"] } }
    const shownNothing = { ...itemsJson, opening: { ...itemsJson.opening, alwaysShown: ["colour"] } }
    const onePlace = withColumns([
      { property: "name", opening: { stepsAside: 2 } },
      { property: "sku", opening: { stepsAside: 2 } }
    ])
    const noColumns = withColumns([])
    expect(
      A.map(
        [
          twice,
          derivedTwice,
          orderedByNothing,
          quickOnNothing,
          rangeOnNothing,
          rangeTwice,
          shownNothing,
          onePlace,
          noColumns
        ],
        (input) => Result.isFailure(decode(input))
      )
    ).toEqual([true, true, true, true, true, true, true, true, true])
    // Not refused: columns with no place, beside one with a place.
    assertDefined(
      decode({
        objectType: "@inventory/scratchpad/EveryTypeRow",
        columns: [
          { property: "name", access: "Reads" },
          { property: "sku", access: "Edits" },
          { property: "tags", access: "Reads", opening: { stepsAside: 1 } }
        ]
      }).pipe(Result.getOrThrow)
    )
  })

  it("refuses repeated sort and quick keys and an always-shown column that steps aside", () => {
    const { order } = itemsJson.opening
    assertDefined(
      decode({
        ...itemsJson,
        opening: { ...itemsJson.opening, order: [...order, { property: "sku", direction: "Desc" }] }
      }).pipe(Result.flip, Result.getOrThrow)
    )
    assertDefined(
      decode({
        ...itemsJson,
        opening: { ...itemsJson.opening, quickFacets: ["uom", "uom"] }
      }).pipe(Result.flip, Result.getOrThrow)
    )
    assertDefined(
      decode({
        ...itemsJson,
        opening: { ...itemsJson.opening, alwaysShown: ["reorderPoint"] }
      }).pipe(Result.flip, Result.getOrThrow)
    )
  })

  it("describes range-filter elements in the schema AST", () => {
    const { ast } = TableOpening.fields.rangeFilters
    const description = SchemaAST.isArrays(ast) ? ast.rest[0]?.context?.annotations?.description : undefined
    expect(description).toBe("A column with a range control.")
  })

  it("says each refusal as one NotADefinition problem, every issue in its words", () => {
    const refused = decode({ ...itemsJson, version: 1, columns: [{ property: "name" }, { property: "name" }] })
    const problem = Result.match(refused, {
      onFailure: (error) => DefinitionProblem.cases.NotADefinition.make({ issue: error.message }),
      onSuccess: () => DefinitionProblem.cases.NotADefinition.make({ issue: "" })
    })
    expect(DefinitionProblem.guards.NotADefinition(problem)).toBe(true)
    expect(Str.isNonEmpty(problem.issue)).toBe(true)
    expect(S.encodeUnknownResult(DefinitionProblem)(problem)).toEqual(
      Result.succeed(DefinitionProblem.cases.NotADefinition.make({ issue: problem.issue }))
    )
  })

  it("keeps a problem whose derivation is none with the key left out", () => {
    const problem = DefinitionProblem.cases.DerivedDiffers.make({
      property: PropertyApiName.make("isActive"),
      said: O.some(DerivationName.make("ItemIsActive")),
      applied: O.none()
    })
    const { said: _said, applied: _applied, ...identified } = problem
    expect(S.encodeUnknownResult(DefinitionProblem)(problem)).toEqual(
      Result.succeed({ ...identified, property: "isActive", said: "ItemIsActive" })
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

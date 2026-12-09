import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import * as ReactDOMServer from "react-dom/server"

import { readerTags } from "@beep/locale/LocaleTag"
import { ObjectTypeApiName, PropertyApiName } from "@beep/table-schema/Identifier"
import {
  CellName,
  ColumnDrawing,
  DefinitionNote,
  DefinitionProblem,
  DerivationName,
  TableDefinition
} from "@beep/table-schema/TableDefinition"

import type { Checked, RowFacts } from "@inventory/data-table/Definition.rules"
import { checkDefinition, decodeDefinition } from "@inventory/data-table/Definition.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { Drawn, Kit } from "@inventory/data-table/Kit.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import { NamedCell } from "@inventory/data-table/NamedCell.rules"
import { Table, TableProblem } from "@inventory/data-table/Table.rules"

import { itemsDefinitionJson } from "../../../../../packages/foundation/modeling/table-schema/test/TableDefinition.fixture.ts"
import { Text } from "../../../../../packages/foundation/ui-system/data-table/test/Table.fixture.ts"
import { itemsMetadata } from "../../DataTable.data.tsx"
import { everyTypeKit, everyTypeMetadata } from "../../EveryType.data.tsx"
import { itemsDerived } from "../../ItemsDerived.data.ts"
import { $I } from "../../internal/identity.ts"
import { experimentKit } from "../../kit/ExperimentKit.data.ts"
import { ScratchItems } from "../../source/ScratchItems.query.ts"

// A format drawing whose rule is still in its encoded form, as a written definition holds it.
// The moment every cell is drawn at.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const reading = readerSettings(now, readerTags.english)

const EncodedFormatDrawing = ColumnDrawing.cases.Format.mapFields(({ rule, ...fields }) => ({
  ...fields,
  rule: S.toEncoded(rule)
}))

const sameNames = S.toEquivalence(S.Array(S.String))
const everyType = Result.getOrThrow(everyTypeMetadata)
const items = Result.getOrThrow(itemsMetadata)
const codeKit = Kit.withCells(everyTypeKit, { Code: NamedCell.of(S.String, Text) })
const readKit = Kit.withCells(everyTypeKit, {
  WithUnit: NamedCell.reading({ unit: S.String }, S.String, Text),
  WithFlag: NamedCell.reading({ flag: S.Boolean }, S.String, Text),
  WithByte: NamedCell.reading({ byte: S.String }, S.String, Text),
  ReadRequired: NamedCell.reading({ name: S.String }, S.String, Text),
  ReadOptional: NamedCell.reading({ flag: S.OptionFromOptionalKey(S.Boolean) }, S.String, Text),
  NumberList: NamedCell.of(S.Array(S.Int), () => null)
})
// Each column reads unless it says otherwise: a definition always says whether a column edits.
const every = (parts: { readonly columns: ReadonlyArray<unknown>; readonly opening?: unknown }) => ({
  objectType: everyType.objectType.apiName,
  ...parts,
  columns: A.map(parts.columns, (column) => (P.isObject(column) ? { access: "Reads", ...column } : column))
})

const readProblems = (input: unknown) =>
  decodeDefinition(input, everyType, readKit).pipe(Result.flip, Result.getOrThrow)

const problemLike = (kind: keyof typeof DefinitionProblem.guards) => (fields: object) =>
  expect.toSatisfy((value: unknown) => {
    if (!DefinitionProblem.guards[kind](value)) return false
    expect(value).toMatchObject(fields)
    return true
  })

describe("a definition held against its row and kit", () => {
  it("collects every decoding issue, including excess keys", () => {
    const problem = A.headNonEmpty(
      readProblems(every({ columns: [{ property: "name", opening: { widht: 10, listed: "yes" } }] }))
    )
    expect(DefinitionProblem.guards.NotADefinition(problem) && problem.issue).toContain("widht")
    expect(DefinitionProblem.guards.NotADefinition(problem) && problem.issue).toContain("listed")
  })

  it("names the definition's intended row and the row it was held against", () => {
    expect(readProblems({ ...every({ columns: [{ property: "name" }] }), objectType: "AnotherRow" })).toEqual([
      DefinitionProblem.cases.ForAnotherRow.make({
        objectType: ObjectTypeApiName.make("AnotherRow"),
        row: everyType.objectType.apiName
      })
    ])
  })

  it("holds the named derivations against what the rows were given", () => {
    expect(items.derived).toEqual(itemsDerived.entries)
    const changed = {
      ...itemsDefinitionJson,
      derived: [
        { property: "isActive", derivation: "Another" },
        { property: "newProperty", derivation: "Unknown" }
      ]
    }
    expect(Result.getOrThrow(Result.flip(decodeDefinition(changed, items, experimentKit)))).toEqual([
      DefinitionProblem.cases.DerivedDiffers.make({
        property: PropertyApiName.make("isActive"),
        said: O.some(DerivationName.make("Another")),
        applied: O.some(DerivationName.make("ItemIsActive"))
      }),
      DefinitionProblem.cases.DerivedDiffers.make({
        property: PropertyApiName.make("newProperty"),
        said: O.some(DerivationName.make("Unknown")),
        applied: O.none()
      }),
      DefinitionProblem.cases.DerivedDiffers.make({
        property: PropertyApiName.make("discontinuedOn"),
        said: O.none(),
        applied: O.some(DerivationName.make("ItemDiscontinuedOn"))
      })
    ])
  })

  it("starts with no named derivations when deriving metadata from a schema, query or object type", () => {
    const fromQuery = Result.getOrThrow(
      Metadata.fromQuery(ScratchItems, experimentKit.valueTypes, {
        primaryKey: "id",
        titleProperty: "name",
        omit: ["stocking"]
      })
    )
    expect([everyType.derived, fromQuery.derived, Metadata.fromObjectType(items.objectType).derived]).toEqual([
      [],
      [],
      []
    ])
  })

  it("names a missing property, an incompatible format and an unregistered cell in the same definition", () => {
    expect(
      readProblems(
        every({
          columns: [
            { property: "absent" },
            {
              property: "name",
              drawing: EncodedFormatDrawing.make({
                rule: { type: "Number", format: { type: "Standard", baseFormatOptions: {} } }
              })
            },
            { property: "flag", drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("NotRegistered") }) }
          ]
        })
      )
    ).toMatchObject([
      problemLike("ColumnNotInRow")({ column: "absent" }),
      problemLike("FormatRefused")({ column: "name", violation: { type: "FormatNotAllowed" } }),
      problemLike("CellNotRegistered")({ column: "flag", cell: "NotRegistered" })
    ])
  })

  it("names every format parameter that reads a missing or non-text sibling", () => {
    const sibling = (propertyApiName: string) => ({ type: "PropertyType", propertyApiName })
    expect(
      readProblems(
        every({
          columns: [
            {
              property: "byte",
              parameters: {
                currency: sibling("currency"),
                zone: sibling("byte"),
                affix: { postfix: sibling("unit") },
                unit: sibling("name")
              }
            }
          ]
        })
      )
    ).toMatchObject([
      problemLike("ParameterRefused")({ column: "byte", violation: { type: "SiblingMissing", sibling: "currency" } }),
      problemLike("ParameterRefused")({ column: "byte", violation: { type: "SiblingNotText", sibling: "byte" } }),
      problemLike("ParameterRefused")({ column: "byte", violation: { type: "SiblingMissing", sibling: "unit" } })
    ])
  })

  it("checks cell value types down to list elements and all declared sibling fields", () => {
    expect(
      readProblems(
        every({
          columns: [
            { property: "tags", drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("NumberList") }) },
            { property: "name", drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("WithUnit") }) },
            { property: "id", drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("WithFlag") }) },
            { property: "byte", drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("WithByte") }) }
          ]
        })
      )
    ).toMatchObject([
      problemLike("CellForAnotherType")({
        column: "tags",
        registered: { elementType: { type: "Integer" } },
        property: { elementType: { type: "String" } }
      }),
      problemLike("CellReadsMissing")({ column: "name", field: "unit" }),
      problemLike("CellReadIncompatible")({
        column: "id",
        field: "flag",
        expectedPresence: "Required",
        actualPresence: "Nullable"
      }),
      problemLike("CellForAnotherType")({ column: "byte" }),
      problemLike("CellReadIncompatible")({
        column: "byte",
        field: "byte",
        expected: { type: "String" },
        actual: { type: "Byte" }
      })
    ])
    assertDefined(
      decodeDefinition(
        every({
          columns: [
            { property: "id", drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("ReadRequired") }) },
            { property: "name", drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("ReadOptional") }) }
          ]
        }),
        everyType,
        readKit
      ).pipe(Result.getOrThrow)
    )
  })

  it("draws Option, plain and nullable sibling fields in their declared decoded representations", () => {
    class FlagAsOption extends S.Opaque<FlagAsOption, { readonly brand: unique symbol }>()(
      S.Struct({ id: S.String, flag: S.OptionFromOptionalKey(S.Boolean) }).pipe(
        $I.annotate("FlagAsOption", { description: "A row with an optional Boolean field represented by Option" })
      )
    ) {}
    class PlainFlag extends S.Opaque<PlainFlag, { readonly brand: unique symbol }>()(
      S.Struct({ id: S.String, flag: S.Boolean }).pipe(
        $I.annotate("PlainFlag", { description: "A row with a required Boolean field" })
      )
    ) {}
    class NullableFlag extends S.Opaque<NullableFlag, { readonly brand: unique symbol }>()(
      S.Struct({ id: S.String, flag: S.NullOr(S.Boolean) }).pipe(
        $I.annotate("NullableFlag", { description: "A row with a nullable Boolean field" })
      )
    ) {}
    const pick = { primaryKey: "id", titleProperty: "id" } as const
    const kit = Kit.withCells(everyTypeKit, {
      OptionFlag: NamedCell.reading({ flag: FlagAsOption.fields.flag }, S.String, ({ fields }) =>
        O.match(fields.flag, { onNone: () => "missing", onSome: (flag) => (flag ? "yes" : "no") })
      ),
      PlainFlag: NamedCell.reading({ flag: PlainFlag.fields.flag }, S.String, ({ fields }) =>
        fields.flag ? "yes" : "no"
      ),
      NullableFlag: NamedCell.reading({ flag: NullableFlag.fields.flag }, S.String, ({ fields }) =>
        P.isNull(fields.flag) ? "null" : fields.flag ? "yes" : "no"
      )
    })
    const optional = Result.getOrThrow(Metadata.fromSchema(FlagAsOption, kit.valueTypes, pick))
    const plain = Result.getOrThrow(Metadata.fromSchema(PlainFlag, kit.valueTypes, pick))
    const nullable = Result.getOrThrow(Metadata.fromSchema(NullableFlag, kit.valueTypes, pick))
    const column = (name: string) => ({
      columns: [
        { property: "id", access: "Reads", drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make(name) }) }
      ]
    })
    const checked: {
      (name: string): (row: RowFacts) => Checked
      (row: RowFacts, name: string): Checked
    } = dual(2, (row: RowFacts, name: string) =>
      Result.getOrThrow(decodeDefinition({ ...column(name), objectType: row.objectType.apiName }, row, kit))
    )
    const optionTable = Result.getOrThrow(Table.fromDefinition(optional, kit, checked(optional, "OptionFlag")))
    const plainTable = Result.getOrThrow(Table.fromDefinition(plain, kit, checked(plain, "PlainFlag")))
    const nullableTable = Result.getOrThrow(Table.fromDefinition(nullable, kit, checked(nullable, "NullableFlag")))
    const text = (drawn: Drawn | undefined) =>
      Drawn.$is("Shown")(drawn) ? ReactDOMServer.renderToStaticMarkup(drawn.element) : undefined
    const optionalRow = S.decodeResult(FlagAsOption)
    expect(
      A.map([{ id: "a", flag: true }, { id: "b" }], (input) =>
        text(optionTable.columns[0]?.draw(Result.getOrThrow(optionalRow(input)), reading))
      )
    ).toEqual(["yes", "missing"])
    expect(text(plainTable.columns[0]?.draw(PlainFlag.make({ id: "c", flag: false }), reading))).toBe("no")
    expect(text(nullableTable.columns[0]?.draw(NullableFlag.make({ id: "d", flag: true }), reading))).toBe("yes")
    expect(text(nullableTable.columns[0]?.draw(NullableFlag.make({ id: "e", flag: null }), reading))).toBe("null")
    expect(
      A.map([plain, nullable], (row) =>
        decodeDefinition({ ...column("OptionFlag"), objectType: row.objectType.apiName }, row, kit).pipe(
          Result.flip,
          Result.getOrThrow
        )
      )
    ).toMatchObject([
      [
        problemLike("CellReadIncompatible")({
          column: "id",
          field: "flag",
          expectedHeld: "Option",
          actualHeld: "Plain"
        })
      ],
      [
        problemLike("CellReadIncompatible")({
          column: "id",
          field: "flag",
          expectedHeld: "Option",
          actualHeld: "Nullable"
        })
      ]
    ])
  })

  it("checks the decoded representation through struct siblings and arrays of structs", () => {
    class WithOption extends S.Opaque<WithOption, { readonly brand: unique symbol }>()(
      S.Struct({ flag: S.OptionFromOptionalKey(S.Boolean) }).pipe(
        $I.annotate("WithOption", { description: "A sibling holding an optional Boolean" })
      )
    ) {}
    class WithNull extends S.Opaque<WithNull, { readonly brand: unique symbol }>()(
      S.Struct({ flag: S.NullOr(S.Boolean) }).pipe(
        $I.annotate("WithNull", { description: "A sibling holding a nullable Boolean" })
      )
    ) {}
    class OptionalRow extends S.Opaque<OptionalRow, { readonly brand: unique symbol }>()(
      S.Struct({
        id: S.String,
        name: S.String,
        settings: WithOption,
        history: S.Array(WithOption)
      }).pipe($I.annotate("OptionalRow", { description: "A row holding Option across nested fields" }))
    ) {}
    class NullableRow extends S.Opaque<NullableRow, { readonly brand: unique symbol }>()(
      S.Struct({
        id: S.String,
        name: S.String,
        settings: WithNull,
        history: S.Array(WithNull)
      }).pipe($I.annotate("NullableRow", { description: "A row holding null across nested fields" }))
    ) {}
    const flagWord = (flag: O.Option<boolean>) =>
      O.match(flag, { onNone: () => "missing", onSome: (yes) => (yes ? "yes" : "no") })
    const kit = Kit.withCells(everyTypeKit, {
      SettingsFlag: NamedCell.reading({ settings: WithOption }, S.String, ({ fields }) =>
        flagWord(fields.settings.flag)
      ),
      HistoryFlags: NamedCell.reading({ history: S.Array(WithOption) }, S.String, ({ fields }) =>
        A.join(
          A.map(fields.history, ({ flag }) => flagWord(flag)),
          ", "
        )
      )
    })
    const pick = { primaryKey: "id", titleProperty: "name" } as const
    const optionMetadata = Result.getOrThrow(Metadata.fromSchema(OptionalRow, kit.valueTypes, pick))
    const nullableMetadata = Result.getOrThrow(Metadata.fromSchema(NullableRow, kit.valueTypes, pick))
    const input = {
      objectType: optionMetadata.objectType.apiName,
      columns: [
        {
          property: "id",
          access: "Reads",
          drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("SettingsFlag") })
        },
        {
          property: "name",
          access: "Reads",
          drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("HistoryFlags") })
        }
      ]
    }
    const proof = Result.getOrThrow(decodeDefinition(input, optionMetadata, kit))
    const table = Result.getOrThrow(Table.fromDefinition(optionMetadata, kit, proof))
    const row = OptionalRow.make({
      id: "a",
      name: "a",
      settings: WithOption.make({ flag: O.some(true) }),
      history: [WithOption.make({ flag: O.none() }), WithOption.make({ flag: O.some(false) })]
    })
    expect(
      A.map(table.columns, (column) => {
        const drawn = column.draw(row, reading)
        return Drawn.$is("Shown")(drawn) ? ReactDOMServer.renderToStaticMarkup(drawn.element) : undefined
      })
    ).toEqual(["yes", "missing, no"])
    expect(
      decodeDefinition({ ...input, objectType: nullableMetadata.objectType.apiName }, nullableMetadata, kit).pipe(
        Result.flip,
        Result.getOrThrow
      )
    ).toMatchObject([
      problemLike("CellReadIncompatible")({
        column: "id",
        field: "settings",
        path: ["flag"],
        expectedHeld: "Option",
        actualHeld: "Nullable"
      }),
      problemLike("CellReadIncompatible")({
        column: "name",
        field: "history",
        path: ["[]", "flag"],
        expectedHeld: "Option",
        actualHeld: "Nullable"
      })
    ])
  })

  it("checks the opening and removals against each property's actual policy", () => {
    expect(
      readProblems(
        every({
          columns: [
            { property: "name", opening: { filterKind: "Date" } },
            { property: "size", opening: { listed: true }, without: { filters: ["Range"] } },
            { property: "tags", opening: { plainHeading: true } }
          ],
          opening: {
            rangeFilters: ["name"],
            order: [{ property: "tags", direction: "Asc" }]
          }
        })
      )
    ).toMatchObject([
      problemLike("FilterKindNotFor")({ column: "name", kind: "Date" }),
      problemLike("RangeFilterNotFor")({ column: "name", dataType: "String" }),
      problemLike("ListedNotFor")({ column: "size", dataType: "Struct" }),
      problemLike("RemovalNotOffered")({ column: "size", offer: "Range" }),
      problemLike("OrderUnsortable")({ column: "tags" })
    ])
    const allowed = Result.getOrThrow(
      decodeDefinition(
        every({
          columns: [
            { property: "name", opening: { filterKind: "Select" }, without: { filters: ["Blank"] } },
            { property: "tags", opening: { listed: true } },
            { property: "byte", opening: { listed: true } },
            { property: "day", opening: { listed: true } },
            { property: "flag", opening: { listed: true } }
          ],
          opening: { rangeFilters: ["byte", "day"] }
        }),
        everyType,
        readKit
      )
    )
    const table = Result.getOrThrow(Table.fromDefinition(everyType, readKit, allowed))
    expect(table.columns[0]?.filters).not.toContain("Blank")
    expect(allowed.definition.opening.rangeFilters).toEqual(["byte", "day"])
  })

  it("refuses opening controls whose required offers were removed", () => {
    expect(
      readProblems(
        every({
          columns: [
            { property: "byte", without: { filters: ["Range"] } },
            { property: "day", without: { filters: ["DateRange"] } },
            { property: "flag", without: { filters: ["Facet"] } }
          ],
          opening: { rangeFilters: ["byte", "day"], quickFacets: ["flag"] }
        })
      )
    ).toMatchObject([
      problemLike("RangeFilterNotFor")({ column: "byte" }),
      problemLike("RangeFilterNotFor")({ column: "day" }),
      problemLike("QuickFacetNotFor")({ column: "flag" })
    ])
  })

  it("lists primitive array elements through Contains and refuses arrays of structs", () => {
    class ListedRow extends S.Opaque<ListedRow, { readonly brand: unique symbol }>()(
      S.Struct({
        id: S.String,
        tags: S.Array(S.String),
        sizes: S.Array(S.Struct({ width: S.Int }))
      }).pipe($I.annotate("ListedRow", { description: "Arrays of scalar values and nested fields" }))
    ) {}
    const metadata = Result.getOrThrow(
      Metadata.fromSchema(ListedRow, everyTypeKit.valueTypes, {
        primaryKey: "id",
        titleProperty: "id"
      })
    )
    const listed = (property: "tags" | "sizes") => ({
      objectType: metadata.objectType.apiName,
      columns: [{ property, access: "Reads", opening: { listed: true } }]
    })
    assertDefined(decodeDefinition(listed("tags"), metadata, everyTypeKit).pipe(Result.getOrThrow))
    expect(
      decodeDefinition(listed("sizes"), metadata, everyTypeKit).pipe(Result.flip, Result.getOrThrow)
    ).toMatchObject([problemLike("ListedNotFor")({ column: "sizes", dataType: "Array" })])
  })

  it("makes a column named as an address key and records the note", () => {
    const metadata = Metadata.fromSpec({
      apiName: "Sorted",
      primaryKey: "sort",
      titleProperty: "sort",
      properties: { sort: { dataType: "String", presence: "Required" } }
    })
    const checked = Result.getOrThrow(
      decodeDefinition(
        {
          objectType: "Sorted",
          columns: [{ property: "sort", access: "Reads" }]
        },
        metadata,
        readKit
      )
    )
    expect(checked.notes).toEqual([DefinitionNote.cases.NameIsAKey.make({ column: PropertyApiName.make("sort") })])
    const table = Result.getOrThrow(Table.fromDefinition(readKit, checked)(metadata))
    expect(table.shows("sort")).toBe(true)
    expect(table.problems).toEqual([TableProblem.NameIsAKey({ name: "sort" })])
  })

  it("constructs all Items columns and checks again when used with another row or kit", () => {
    const checked = Result.getOrThrow(decodeDefinition(itemsDefinitionJson, items, experimentKit))
    const table = Result.getOrThrow(Table.fromDefinition(items, experimentKit, checked))
    expect(A.map(table.columns, ({ property }) => property.name)).toEqual(
      A.map(itemsDefinitionJson.columns, ({ property }) => property)
    )
    expect(A.flatMap(table.columns, (column) => column.problems)).toEqual([])
    expect(checked.definition.opening.rangeFilters).toEqual(["quantityOnHand", "unitCost", "firstReceivedOn"])
    expect(Result.getOrThrow(Result.flip(Table.fromDefinition(everyType, experimentKit, checked)))).toContainEqual(
      DefinitionProblem.cases.ForAnotherRow.make({
        objectType: items.objectType.apiName,
        row: everyType.objectType.apiName
      })
    )
    expect(Result.getOrThrow(Result.flip(Table.fromDefinition(items, everyTypeKit, checked)))).toContainEqual(
      DefinitionProblem.cases.CellNotRegistered.make({
        column: PropertyApiName.make("sku"),
        cell: CellName.make("Code")
      })
    )
  })

  it.effect(
    "resolves every generated Every type definition, in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const names = S.NonEmptyArray(
        S.Enum({ Name: "name", Byte: "byte", Day: "day", Flag: "flag", Tags: "tags", Size: "size" })
      ).check(S.isUnique())
      const result = yield* Arbitrary.checkEffect(
        Arbitrary.schema(names),
        (properties) => {
          const checked = decodeDefinition(
            every({
              columns: A.map(properties, (property) =>
                property === "name"
                  ? { property, drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("Code") }) }
                  : property === "byte"
                    ? {
                        property,
                        drawing: EncodedFormatDrawing.make({
                          rule: { type: "Number", format: { type: "Standard", baseFormatOptions: {} } }
                        })
                      }
                    : { property }
              )
            }),
            everyType,
            codeKit
          )
          return checked.pipe(
            Result.flatMap((proof) => Table.fromDefinition(everyType, codeKit, proof)),
            Result.match({
              onFailure: () => false,
              onSuccess: (table) =>
                sameNames(
                  A.map(table.columns, ({ property }) => property.name),
                  properties
                )
            })
          )
        },
        { runs: 50 }
      )
      expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
    })
  )

  it.effect(
    "never throws and names the affected input columns",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const result = yield* Arbitrary.checkEffect(
        Arbitrary.schema(TableDefinition.fields.columns),
        (columns) => {
          const definition = TableDefinition.make({
            objectType: ObjectTypeApiName.make(everyType.objectType.apiName),
            columns
          })
          const identifiesInput = (problem: DefinitionProblem) =>
            "column" in problem && A.some(columns, (column) => column.property === problem.column)
          return Result.match(checkDefinition(definition, everyType, codeKit), {
            onFailure: A.every(identifiesInput),
            onSuccess: ({ notes }) =>
              A.every(notes, (note) => A.some(columns, (column) => column.property === note.column))
          })
        },
        { runs: 50 }
      )
      expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
    })
  )

  it("does not assume a row has only the columns shown", () => {
    const checked = Result.getOrThrow(decodeDefinition(every({ columns: [{ property: "name" }] }), everyType, readKit))
    expect(Result.getOrThrow(Table.fromDefinition(everyType, readKit, checked)).shows("byte")).toBe(false)
  })
})

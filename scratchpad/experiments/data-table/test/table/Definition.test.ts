import { describe, expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import * as ReactDOMServer from "react-dom/server"

import { itemsMetadata } from "../../DataTable.data.tsx"
import { everyTypeKit, everyTypeMetadata } from "../../EveryType.data.tsx"
import { itemsDerived } from "../../ItemsDerived.data.ts"
import { ObjectTypeApiName } from "../../core/Identifier/Identifier.model.ts"
import { experimentKit } from "../../kit/ExperimentKit.data.ts"
import { ScratchItems } from "../../source/ScratchItems.query.ts"
import { checkDefinition, decodeDefinition } from "../../table/Definition.rules.ts"
import { Drawn, Kit } from "../../table/Kit.ts"
import { Metadata } from "../../table/Metadata.ts"
import { NamedCell } from "../../table/NamedCell.ts"
import { Table, TableProblem } from "../../table/Table.ts"
import type { DefinitionProblem } from "../../table/TableDefinition.ts"
import { TableDefinition } from "../../table/TableDefinition.ts"
import { Text } from "./Table.fixture.ts"
import { itemsDefinitionJson } from "./TableDefinition.fixture.ts"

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
const every = (columns: ReadonlyArray<unknown>, opening?: unknown) => ({
  objectType: everyType.objectType.apiName,
  columns,
  ...(opening === undefined ? {} : { opening })
})

const readProblems = (input: unknown) =>
  decodeDefinition(input, everyType, readKit).pipe(Result.flip, Result.getOrThrow)

describe("a definition held against its row and kit", () => {
  it("collects every decoding issue, including excess keys", () => {
    const [problem] = readProblems(every([{ property: "name", opening: { widht: 10, listed: "yes" } }]))
    expect(problem).toMatchObject({ _tag: "NotADefinition" })
    if (problem?._tag === "NotADefinition") {
      expect(problem.issue).toContain("widht")
      expect(problem.issue).toContain("listed")
    }
  })

  it("names the definition's intended row and the row it was held against", () => {
    expect(readProblems({ ...every([{ property: "name" }]), objectType: "AnotherRow" })).toEqual([
      { _tag: "ForAnotherRow", objectType: "AnotherRow", row: everyType.objectType.apiName }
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
      { _tag: "DerivedDiffers", property: "isActive", said: O.some("Another"), applied: O.some("ItemIsActive") },
      { _tag: "DerivedDiffers", property: "newProperty", said: O.some("Unknown"), applied: O.none() },
      { _tag: "DerivedDiffers", property: "discontinuedOn", said: O.none(), applied: O.some("ItemDiscontinuedOn") }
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
        every([
          { property: "absent" },
          {
            property: "name",
            drawing: { _tag: "Format", rule: { type: "Number", format: { type: "Standard", baseFormatOptions: {} } } }
          },
          { property: "flag", drawing: { _tag: "Cell", name: "NotRegistered" } }
        ])
      )
    ).toMatchObject([
      { _tag: "ColumnNotInRow", column: "absent" },
      { _tag: "FormatRefused", column: "name", violation: { type: "FormatNotAllowed" } },
      { _tag: "CellNotRegistered", column: "flag", cell: "NotRegistered" }
    ])
  })

  it("names every format parameter that reads a missing or non-text sibling", () => {
    const sibling = (propertyApiName: string) => ({ type: "PropertyType", propertyApiName })
    expect(
      readProblems(
        every([
          {
            property: "byte",
            parameters: {
              currency: sibling("currency"),
              zone: sibling("byte"),
              affix: { postfix: sibling("unit") },
              unit: sibling("name")
            }
          }
        ])
      )
    ).toMatchObject([
      { _tag: "ParameterRefused", column: "byte", violation: { type: "SiblingMissing", sibling: "currency" } },
      { _tag: "ParameterRefused", column: "byte", violation: { type: "SiblingNotText", sibling: "byte" } },
      { _tag: "ParameterRefused", column: "byte", violation: { type: "SiblingMissing", sibling: "unit" } }
    ])
  })

  it("checks cell value types down to list elements and all declared sibling fields", () => {
    expect(
      readProblems(
        every([
          { property: "tags", drawing: { _tag: "Cell", name: "NumberList" } },
          { property: "name", drawing: { _tag: "Cell", name: "WithUnit" } },
          { property: "id", drawing: { _tag: "Cell", name: "WithFlag" } },
          { property: "byte", drawing: { _tag: "Cell", name: "WithByte" } }
        ])
      )
    ).toMatchObject([
      {
        _tag: "CellForAnotherType",
        column: "tags",
        registered: { elementType: { type: "Integer" } },
        property: { elementType: { type: "String" } }
      },
      { _tag: "CellReadsMissing", column: "name", field: "unit" },
      {
        _tag: "CellReadIncompatible",
        column: "id",
        field: "flag",
        expectedPresence: "Required",
        actualPresence: "Nullable"
      },
      { _tag: "CellForAnotherType", column: "byte" },
      {
        _tag: "CellReadIncompatible",
        column: "byte",
        field: "byte",
        expected: { type: "String" },
        actual: { type: "Byte" }
      }
    ])
    expect(
      Result.isSuccess(
        decodeDefinition(
          every([
            { property: "id", drawing: { _tag: "Cell", name: "ReadRequired" } },
            { property: "name", drawing: { _tag: "Cell", name: "ReadOptional" } }
          ]),
          everyType,
          readKit
        )
      )
    ).toBe(true)
  })

  it("draws Option, plain and nullable sibling fields in their declared decoded representations", () => {
    const FlagAsOption = S.Struct({ id: S.String, flag: S.OptionFromOptionalKey(S.Boolean) })
    const PlainFlag = S.Struct({ id: S.String, flag: S.Boolean })
    const NullableFlag = S.Struct({ id: S.String, flag: S.NullOr(S.Boolean) })
    const pick = { primaryKey: "id", titleProperty: "id" } as const
    const kit = Kit.withCells(everyTypeKit, {
      OptionFlag: NamedCell.reading({ flag: FlagAsOption.fields.flag }, S.String, ({ fields }) =>
        O.match(fields.flag, { onNone: () => "missing", onSome: (flag) => (flag ? "yes" : "no") })
      ),
      PlainFlag: NamedCell.reading({ flag: PlainFlag.fields.flag }, S.String, ({ fields }) =>
        fields.flag ? "yes" : "no"
      ),
      NullableFlag: NamedCell.reading({ flag: NullableFlag.fields.flag }, S.String, ({ fields }) =>
        fields.flag === null ? "null" : fields.flag ? "yes" : "no"
      )
    })
    const optional = Result.getOrThrow(Metadata.fromSchema(FlagAsOption, kit.valueTypes, pick))
    const plain = Result.getOrThrow(Metadata.fromSchema(PlainFlag, kit.valueTypes, pick))
    const nullable = Result.getOrThrow(Metadata.fromSchema(NullableFlag, kit.valueTypes, pick))
    const column = (name: string) => ({
      objectType: "Row",
      columns: [{ property: "id", drawing: { _tag: "Cell", name } }]
    })
    const checked = (name: string, row: Parameters<typeof decodeDefinition>[1]) =>
      Result.getOrThrow(decodeDefinition(column(name), row, kit))
    const optionTable = Result.getOrThrow(Table.fromDefinition(optional, kit, checked("OptionFlag", optional)))
    const plainTable = Result.getOrThrow(Table.fromDefinition(plain, kit, checked("PlainFlag", plain)))
    const nullableTable = Result.getOrThrow(Table.fromDefinition(nullable, kit, checked("NullableFlag", nullable)))
    const text = (drawn: Drawn | undefined) =>
      drawn?._tag === "Shown" ? ReactDOMServer.renderToStaticMarkup(drawn.element) : drawn?._tag
    const optionalRow = S.decodeResult(FlagAsOption)
    expect(
      A.map([{ id: "a", flag: true }, { id: "b" }], (input) =>
        text(optionTable.columns[0]?.draw(Result.getOrThrow(optionalRow(input))))
      )
    ).toEqual(["yes", "missing"])
    expect(text(plainTable.columns[0]?.draw({ id: "c", flag: false }))).toBe("no")
    expect(text(nullableTable.columns[0]?.draw({ id: "d", flag: true }))).toBe("yes")
    expect(text(nullableTable.columns[0]?.draw({ id: "e", flag: null }))).toBe("null")
    expect(
      A.map([plain, nullable], (row) =>
        decodeDefinition(column("OptionFlag"), row, kit).pipe(Result.flip, Result.getOrThrow)
      )
    ).toMatchObject([
      [{ _tag: "CellReadIncompatible", column: "id", field: "flag", expectedHeld: "Option", actualHeld: "Plain" }],
      [{ _tag: "CellReadIncompatible", column: "id", field: "flag", expectedHeld: "Option", actualHeld: "Nullable" }]
    ])
  })

  it("checks the decoded representation through struct siblings and arrays of structs", () => {
    const WithOption = S.Struct({ flag: S.OptionFromOptionalKey(S.Boolean) })
    const WithNull = S.Struct({ flag: S.NullOr(S.Boolean) })
    const OptionalRow = S.Struct({
      id: S.String,
      name: S.String,
      settings: WithOption,
      history: S.Array(WithOption)
    })
    const NullableRow = S.Struct({
      id: S.String,
      name: S.String,
      settings: WithNull,
      history: S.Array(WithNull)
    })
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
      objectType: "Row",
      columns: [
        { property: "id", drawing: { _tag: "Cell", name: "SettingsFlag" } },
        { property: "name", drawing: { _tag: "Cell", name: "HistoryFlags" } }
      ]
    }
    const proof = Result.getOrThrow(decodeDefinition(input, optionMetadata, kit))
    const table = Result.getOrThrow(Table.fromDefinition(optionMetadata, kit, proof))
    const row = OptionalRow.make({
      id: "a",
      name: "a",
      settings: { flag: O.some(true) },
      history: [{ flag: O.none() }, { flag: O.some(false) }]
    })
    expect(
      A.map(table.columns, (column) => {
        const drawn = column.draw(row)
        return drawn._tag === "Shown" ? ReactDOMServer.renderToStaticMarkup(drawn.element) : drawn._tag
      })
    ).toEqual(["yes", "missing, no"])
    expect(decodeDefinition(input, nullableMetadata, kit).pipe(Result.flip, Result.getOrThrow)).toMatchObject([
      {
        _tag: "CellReadIncompatible",
        column: "id",
        field: "settings",
        path: ["flag"],
        expectedHeld: "Option",
        actualHeld: "Nullable"
      },
      {
        _tag: "CellReadIncompatible",
        column: "name",
        field: "history",
        path: ["[]", "flag"],
        expectedHeld: "Option",
        actualHeld: "Nullable"
      }
    ])
  })

  it("checks the opening and removals against each property's actual policy", () => {
    expect(
      readProblems(
        every(
          [
            { property: "name", opening: { filterKind: "Date" } },
            { property: "size", opening: { listed: true }, without: { filters: ["Range"] } },
            { property: "tags", opening: { plainHeading: true } }
          ],
          {
            rangeFilters: ["name"],
            order: [{ property: "tags", direction: "Asc" }]
          }
        )
      )
    ).toMatchObject([
      { _tag: "FilterKindNotFor", column: "name", kind: "Date" },
      { _tag: "RangeFilterNotFor", column: "name", dataType: "String" },
      { _tag: "ListedNotFor", column: "size", dataType: "Struct" },
      { _tag: "RemovalNotOffered", column: "size", offer: "Range" },
      { _tag: "OrderUnsortable", column: "tags" }
    ])
    const allowed = Result.getOrThrow(
      decodeDefinition(
        every(
          [
            { property: "name", opening: { filterKind: "Select" }, without: { filters: ["Blank"] } },
            { property: "tags", opening: { listed: true } },
            { property: "byte", opening: { listed: true } },
            { property: "day", opening: { listed: true } },
            { property: "flag", opening: { listed: true } }
          ],
          { rangeFilters: ["byte", "day"] }
        ),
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
        every(
          [
            { property: "byte", without: { filters: ["Range"] } },
            { property: "day", without: { filters: ["DateRange"] } },
            { property: "flag", without: { filters: ["Facet"] } }
          ],
          { rangeFilters: ["byte", "day"], quickFacets: ["flag"] }
        )
      )
    ).toMatchObject([
      { _tag: "RangeFilterNotFor", column: "byte" },
      { _tag: "RangeFilterNotFor", column: "day" },
      { _tag: "QuickFacetNotFor", column: "flag" }
    ])
  })

  it("lists primitive array elements through Contains and refuses arrays of structs", () => {
    const row = S.Struct({
      id: S.String,
      tags: S.Array(S.String),
      sizes: S.Array(S.Struct({ width: S.Int }))
    })
    const metadata = Result.getOrThrow(
      Metadata.fromSchema(row, everyTypeKit.valueTypes, {
        primaryKey: "id",
        titleProperty: "id"
      })
    )
    const listed = (property: "tags" | "sizes") => ({
      objectType: metadata.objectType.apiName,
      columns: [{ property, opening: { listed: true } }]
    })
    expect(Result.isSuccess(decodeDefinition(listed("tags"), metadata, everyTypeKit))).toBe(true)
    expect(
      decodeDefinition(listed("sizes"), metadata, everyTypeKit).pipe(Result.flip, Result.getOrThrow)
    ).toMatchObject([{ _tag: "ListedNotFor", column: "sizes", dataType: "Array" }])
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
          columns: [{ property: "sort" }]
        },
        metadata,
        readKit
      )
    )
    expect(checked.notes).toEqual([{ _tag: "NameIsAKey", column: "sort" }])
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
    expect(Result.getOrThrow(Result.flip(Table.fromDefinition(everyType, experimentKit, checked)))).toContainEqual({
      _tag: "ForAnotherRow",
      objectType: items.objectType.apiName,
      row: everyType.objectType.apiName
    })
    expect(Result.getOrThrow(Result.flip(Table.fromDefinition(items, everyTypeKit, checked)))).toContainEqual({
      _tag: "CellNotRegistered",
      column: "sku",
      cell: "Code"
    })
  })

  it.effect(
    "resolves every generated Every type definition, in order",
    Effect.fnUntraced(function* () {
      const names = S.NonEmptyArray(S.Literals(["name", "byte", "day", "flag", "tags", "size"])).check(S.isUnique())
      const result = yield* Arbitrary.checkEffect(
        Arbitrary.schema(names),
        (properties) => {
          const checked = decodeDefinition(
            every(
              A.map(properties, (property) =>
                property === "name"
                  ? { property, drawing: { _tag: "Cell", name: "Code" } }
                  : property === "byte"
                    ? {
                        property,
                        drawing: {
                          _tag: "Format",
                          rule: { type: "Number", format: { type: "Standard", baseFormatOptions: {} } }
                        }
                      }
                    : { property }
              )
            ),
            everyType,
            codeKit
          )
          return Result.getOrElse(
            Result.map(
              Result.flatMap(checked, (proof) => Table.fromDefinition(everyType, codeKit, proof)),
              (table) =>
                sameNames(
                  A.map(table.columns, ({ property }) => property.name),
                  properties
                )
            ),
            () => false
          )
        },
        { runs: 50 }
      )
      expect(Arbitrary.formatCheckFailure(result)).toBeUndefined()
    })
  )

  it.effect(
    "never throws and names the affected input columns",
    Effect.fnUntraced(function* () {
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
    const checked = Result.getOrThrow(decodeDefinition(every([{ property: "name" }]), everyType, readKit))
    expect(Result.getOrThrow(Table.fromDefinition(everyType, readKit, checked)).shows("byte")).toBe(false)
  })
})

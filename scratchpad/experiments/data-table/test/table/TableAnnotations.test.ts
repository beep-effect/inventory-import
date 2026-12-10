import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { Internals } from "@alchemy.run/domain/Model"
import * as ReactDOMServer from "react-dom/server"

import { readerTags } from "@beep/locale/LocaleTag"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { TableKeep } from "@beep/table-schema/TableAddress"
import { AnnotationProblem, ColumnAnnotation, tableAnnotationFor } from "@beep/table-schema/TableAnnotations"
import type { TableDefinition } from "@beep/table-schema/TableDefinition"
import { ColumnOpening, TableOpening } from "@beep/table-schema/TableDefinition"

import { checkDefinition } from "@inventory/data-table/Definition.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import type { Kit } from "@inventory/data-table/Kit.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import type { DefinedTable } from "@inventory/data-table/Table.rules"
import { Table } from "@inventory/data-table/Table.rules"
import { definitionFromAnnotations } from "@inventory/data-table/TableAnnotations.rules"
import { layoutOf } from "@inventory/data-table/TableOpening.rules"

import { itemsTable } from "../../DataTable.data.tsx"
import { EveryTypeRow, everyTypeKit, everyTypeMetadata, everyTypeRows, everyTypeTable } from "../../EveryType.data.tsx"
import { itemsDerived } from "../../ItemsDerived.data.ts"
import { $I } from "../../internal/identity.ts"
import { experimentKit } from "../../kit/ExperimentKit.data.ts"
import { AnnotatedItemRow } from "../../source/AnnotatedItemRow.data.ts"
import { itemsTableKeep } from "../../source/ItemTableSettings.data.ts"
import { ScratchItemsApi, scratchItemsLayer } from "../../source/ScratchItems.layer.ts"
import { fileSamples } from "../../source/ScratchItems.query.ts"

// The moment every cell is drawn at.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const reading = readerSettings(now, readerTags.english)

const keep = TableKeep.cases.Local.make({})
const unannotatedRow = () => S.Struct(NamedRow.fields)

const opening = TableOpening.make({})
const column = ColumnAnnotation.make({ opening: ColumnOpening.make({ width: O.some(123) }) })
class NamedRow extends S.Opaque<NamedRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String,
    name: S.String.annotateKey({
      title: "Title as Written",
      dataTableColumn: column
    })
  }).pipe($I.annotate("NamedRow", { description: "A row with title and column annotations" }))
) {}

const refusal = (row: Parameters<typeof definitionFromAnnotations>[0]) =>
  definitionFromAnnotations(row, keep).pipe(Result.flip, Result.getOrThrow)

const materialize: {
  <Row>(metadata: Metadata<Row>, kit: Kit): (definition: TableDefinition) => DefinedTable<Row>
  <Row>(definition: TableDefinition, metadata: Metadata<Row>, kit: Kit): DefinedTable<Row>
} = dual(3, <Row>(definition: TableDefinition, metadata: Metadata<Row>, kit: Kit) => {
  const checked = Result.getOrThrow(checkDefinition(definition, metadata, kit))
  return Result.getOrThrow(Table.fromDefinition(metadata, kit, checked))
})

// Whether a column edits is said by a table's definition, never by a row's annotation, so it is left out of the shape.
const shape = ({ keep, opening, columns }: TableDefinition) => ({
  keep,
  opening,
  columns: A.map(columns, Struct.omit(["label", "access"]))
})

const resolved = <Row>(table: DefinedTable<Row>) =>
  A.map(table.columns, (column) => ({
    property: column.property.name,
    label: column.label,
    from: column.from,
    formats: column.formats,
    filters: column.filters,
    metrics: column.metrics,
    groupings: column.groupings,
    sortable: column.sortable,
    problems: column.problems
  }))

const drawn: {
  <Row>(row: Row): (table: DefinedTable<Row>) => ReadonlyArray<string>
  <Row>(table: DefinedTable<Row>, row: Row): ReadonlyArray<string>
} = dual(2, <Row>(table: DefinedTable<Row>, row: Row) =>
  A.map(table.columns, (column) => {
    const draw: Drawn = column.draw(row, reading)
    return Drawn.$match(draw, {
      Shown: ({ element }) => ReactDOMServer.renderToStaticMarkup(element),
      Blank: () => "Blank",
      Missing: () => "Missing",
      Mismatch: () => "Mismatch",
      Refused: () => "Refused"
    })
  })
)

describe("a row's default table annotations", () => {
  it("uses the order and a decoded Option width from key annotations", () => {
    const row = unannotatedRow().pipe(
      $I.annotate("Names", {
        description: "A named row",
        dataTable: tableAnnotationFor(NamedRow)({ columns: ["name", "id"], opening })
      })
    )
    const definition = row.pipe(definitionFromAnnotations(keep), Result.getOrThrow)
    expect(definition.objectType).toBe("@inventory/scratchpad/Names")
    expect(A.map(definition.columns, (column) => column.property)).toEqual(["name", "id"])
    expect(A.map(definition.columns, (column) => column.opening.width)).toEqual([O.some(123), O.none()])
    expect(A.map(definition.columns, (column) => column.label)).toEqual([O.none(), O.none()])
  })

  it("says a default is absent without reading the field annotations", () => {
    expect(refusal(NamedRow)).toEqual([AnnotationProblem.cases.TableAnnotationMissing.make({})])
  })

  it("distinguishes a table annotation hidden by a later check", () => {
    const row = unannotatedRow().pipe(
      $I.annotate("HiddenNames", {
        description: "Names with a later row check",
        dataTable: tableAnnotationFor(NamedRow)({ columns: ["name"], opening })
      }),
      S.check(S.makeFilter((row: { readonly id: string }) => Str.isNonEmpty(row.id)))
    )
    expect(refusal(row)).toEqual([AnnotationProblem.cases.TableAnnotationHidden.make({})])
  })

  it("names the listed field the row lacks and the annotated field the table excludes", () => {
    const row = unannotatedRow().annotate({ dataTable: { columns: ["unknown", "id"], opening } })
    expect(refusal(row)).toEqual([
      AnnotationProblem.cases.ListedFieldMissing.make({ field: PropertyApiName.make("unknown") }),
      AnnotationProblem.cases.AnnotatedNotListed.make({ field: PropertyApiName.make("name") })
    ])
  })

  it("refuses encoded settings in place of a decoded field annotation", () => {
    const invalid = S.String.annotateKey({
      // @ts-expect-error The annotation is decoded ColumnAnnotation data, including an Option width.
      dataTableColumn: { opening: { width: 123 } }
    })
    class MalformedRow extends S.Opaque<MalformedRow, { readonly brand: unique symbol }>()(
      S.Struct({ name: invalid })
        .annotate({ dataTable: { columns: ["name"], opening } })
        .pipe($I.annotate("MalformedRow", { description: "A row with a malformed table column annotation" }))
    ) {}
    expect(refusal(MalformedRow)).toEqual([
      AnnotationProblem.cases.AnnotationNotRead.make({ field: PropertyApiName.make("name") })
    ])
  })

  it("refuses a malformed table annotation and an invalid assembled opening separately", () => {
    const malformed = unannotatedRow().annotate({
      // @ts-expect-error The default table requires at least one named field.
      dataTable: { columns: [], opening }
    })
    const invalidOpening = unannotatedRow().annotate({
      dataTable: {
        columns: ["name"],
        opening: TableOpening.make({ alwaysShown: [PropertyApiName.make("id")] })
      }
    })
    expect(refusal(malformed)).toEqual([AnnotationProblem.cases.TableAnnotationNotRead.make({})])
    const problems = refusal(invalidOpening)
    expect(problems).toHaveLength(1)
    const problem = A.headNonEmpty(problems)
    expect(AnnotationProblem.guards.DefinitionNotRead(problem) && problem.issue).toContain(
      "only columns the definition shows"
    )
  })

  it("keeps field annotations off value nodes and row annotations off keys at compile time", () => {
    const wrongPlace = S.String.pipe(
      $I.annotate("WrongPlace", {
        description: "A field annotation belongs on a key",
        // @ts-expect-error A field table annotation must use annotateKey.
        dataTableColumn: column
      })
    )
    const wrongKey = S.String.annotateKey({
      // @ts-expect-error A row's default table belongs on its struct, rather than its keys.
      dataTable: { columns: ["name"], opening }
    })
    const wrongName = tableAnnotationFor(NamedRow)({
      // @ts-expect-error Authoring against the struct rejects column names absent from the row.
      columns: ["misspelled"],
      opening
    })
    expect([
      wrongPlace.ast.annotations?.dataTableColumn,
      wrongKey.ast.context?.annotations?.dataTable,
      wrongName.columns
    ]).toEqual([column, { columns: ["name"], opening }, ["misspelled"]])
  })

  it("materializes the Every type annotations with the builder's complete opening, offers and drawings", () => {
    const definition = EveryTypeRow.pipe(definitionFromAnnotations(keep), Result.getOrThrow)
    const fromFields = materialize(definition, Result.getOrThrow(everyTypeMetadata), everyTypeKit)
    const builder = Result.getOrThrow(everyTypeTable)
    expect(shape(definition)).toEqual(shape(builder.definition))
    expect(layoutOf(definition)).toEqual(layoutOf(builder.definition))
    expect(definition.objectType).toBe(builder.definition.objectType)
    expect(definition.derived).toEqual(builder.definition.derived)
    expect(resolved(fromFields)).toEqual(resolved(builder))
    for (const row of Result.getOrThrow(everyTypeRows)) {
      expect(drawn(fromFields, row)).toEqual(drawn(builder, row))
    }
  })
})

layer(scratchItemsLayer)("the annotated Items view", (it) => {
  it.effect(
    "draws both sample files with the builder's headings, format rules and offers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RpcClientError.RpcClientError, Internals | Scope.Scope> {
      const definition = AnnotatedItemRow.pipe(definitionFromAnnotations(itemsTableKeep), Result.getOrThrow)
      const metadata = Result.getOrThrow(
        Metadata.fromSchema(AnnotatedItemRow, experimentKit.valueTypes, {
          primaryKey: "id",
          titleProperty: "name",
          omit: ["stocking"]
        })
      )
      const fromFields = materialize(definition, metadata, experimentKit)
      const builder = Result.getOrThrow(itemsTable)
      expect(shape(definition)).toEqual(shape(builder.definition))
      expect(layoutOf(definition)).toEqual(layoutOf(builder.definition))
      expect(definition.objectType).toBe("@inventory/scratchpad/AnnotatedItemRow")
      expect(definition.derived).toEqual([])
      expect(A.dedupe(A.map(definition.columns, ({ access }) => access))).toEqual(["Reads"])
      expect(builder.definition.derived).toEqual(itemsDerived.entries)
      expect(resolved(fromFields)).toEqual(resolved(builder))
      expect(
        A.map(
          A.filter(fromFields.columns, ({ property }) => property.name === "sku" || property.name === "uom"),
          ({ label }) => label
        )
      ).toEqual(["SKU", "UoM"])

      const api = yield* ScratchItemsApi.clientInProcess
      const counts = yield* Effect.forEach(
        fileSamples,
        (sample) =>
          api.ScratchItems.entries({ sample }).pipe(
            Stream.runCollect,
            Effect.map((rows) => {
              for (const stored of rows) {
                const row = itemsDerived.row(stored)
                expect(drawn(fromFields, AnnotatedItemRow.make(row))).toEqual(drawn(builder, row))
              }
              return rows.length
            })
          ),
        { concurrency: 1 }
      )
      expect(counts).toEqual([155, 25])
    })
  )
})

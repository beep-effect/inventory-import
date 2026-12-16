/** Low-level fixtures for resolving rows and error cases outside a checked screen definition. */
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { FormatParameters } from "@beep/table-schema/FormatChoice"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { ObjectType } from "@beep/table-schema/ObjectType"
import { isAddressKey } from "@beep/table-schema/TableAddress"
import { checkFormat } from "@beep/table-schema/ValueFormatPolicy"

import type { Kit } from "@inventory/data-table/Kit.rules"
import type { ColumnName, DynamicRow, Present } from "@inventory/data-table/Metadata.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import type { Override, ResolvedColumn } from "@inventory/data-table/Resolve.rules"
import { resolve, resolveReader } from "@inventory/data-table/Resolve.rules"
import type { Once, Table } from "@inventory/data-table/Table.rules"
import { TableProblem, catalogued } from "@inventory/data-table/Table.rules"

interface Preview<Row, Names extends ReadonlyArray<ColumnName<Row>>> extends Table<Row, Names> {
  readonly column: {
    <K extends Names[number]>(override: Override<Row, Present<Row[K]>>): (name: K) => Preview<Row, Names>
    <K extends Names[number]>(name: K, override: Override<Row, Present<Row[K]>>): Preview<Row, Names>
  }
}

const noParameters = FormatParameters.make({})

// What an override's format breaks: a cell beside it, or the formats policy of the column's data type.
const formatProblems: {
  <Row, A>(name: string, override: Override<Row, A>): (metadata: Metadata<Row>) => ReadonlyArray<TableProblem>
  <Row, A>(metadata: Metadata<Row>, name: string, override: Override<Row, A>): ReadonlyArray<TableProblem>
} = dual(3, <Row, A>(metadata: Metadata<Row>, name: string, override: Override<Row, A>): ReadonlyArray<TableProblem> =>
  O.match(O.fromUndefinedOr(override.format), {
    onNone: (): ReadonlyArray<TableProblem> => [],
    onSome: (rule) =>
      A.appendAll(
        // A cell of the column's own, written or named, besides a format.
        O.firstSomeOf([
          O.map(O.fromUndefinedOr(override.cell), () => name),
          O.map(O.fromUndefinedOr(override.named), () => name)
        ]).pipe(
          O.match({
            onNone: (): ReadonlyArray<TableProblem> => [],
            onSome: (owned) => [TableProblem.CellAndFormat({ name: owned })]
          })
        ),
        O.match(
          A.findFirst(metadata.ordered, (reader) => reader.name === name),
          {
            onNone: (): ReadonlyArray<TableProblem> => [],
            onSome: (reader) =>
              A.map(
                checkFormat(
                  rule,
                  { name: PropertyApiName.make(name), type: reader.definition.dataType },
                  metadata.objectType.properties
                ),
                (violation) => TableProblem.FormatRefused({ name, violation })
              )
          }
        )
      )
  })
)

const makeTable: {
  <Row>(
    kit: Kit,
    named: Named<Row>
  ): <Names extends ReadonlyArray<ColumnName<Row>>>(metadata: Metadata<Row>) => Preview<Row, Names>
  <Row, Names extends ReadonlyArray<ColumnName<Row>>>(
    metadata: Metadata<Row>,
    kit: Kit,
    named: Named<Row>
  ): Preview<Row, Names>
} = dual(
  3,
  <Row, Names extends ReadonlyArray<ColumnName<Row>>>(
    metadata: Metadata<Row>,
    kit: Kit,
    named: Named<Row>
  ): Preview<Row, Names> => ({
    metadata,
    kit,
    shows: (name) => A.some(named.columns, (column) => column.property.name === name),
    columns: named.columns,
    problems: named.problems,
    column: dual(2, <K extends Names[number]>(name: K, override: Override<Row, Present<Row[K]>>): Preview<Row, Names> =>
      A.some(named.columns, (column) => column.property.name === name)
        ? makeTable(metadata, kit, {
            columns: A.map(named.columns, (column) =>
              column.property.name === name
                ? O.match(O.fromUndefinedOr(override.formats), {
                    onNone: () => catalogued(metadata, resolve(kit, metadata, name, override), noParameters),
                    onSome: (formats) => catalogued(metadata, resolve(kit, metadata, name, override), formats)
                  })
                : column
            ),
            problems: A.appendAll(named.problems, formatProblems(metadata, name, override))
          })
        : makeTable(metadata, kit, {
            columns: named.columns,
            problems: A.append(named.problems, TableProblem.NotAColumn({ name }))
          })
    )
  })
)

interface Named<Row> {
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
  readonly problems: ReadonlyArray<TableProblem>
}

// The columns of the names, in order. A name the metadata lacks, or a name given before, makes no column and is said
// as a problem: a column is never dropped without a word.
const resolveNamed: {
  (kit: Kit, names: ReadonlyArray<string>): <Row>(metadata: Metadata<Row>) => Named<Row>
  <Row>(metadata: Metadata<Row>, kit: Kit, names: ReadonlyArray<string>): Named<Row>
} = dual(3, <Row>(metadata: Metadata<Row>, kit: Kit, names: ReadonlyArray<string>): Named<Row> =>
  A.reduce(names, { columns: [], problems: [] }, (acc: Named<Row>, name): Named<Row> =>
    A.some(acc.columns, (column) => column.property.name === name)
      ? { columns: acc.columns, problems: A.append(acc.problems, TableProblem.NamedTwice({ name })) }
      : O.match(
          A.findFirst(metadata.ordered, (reader) => reader.name === name),
          {
            onNone: () => ({
              columns: acc.columns,
              problems: A.append(acc.problems, TableProblem.NotAProperty({ name }))
            }),
            onSome: (reader) => ({
              columns: A.append(acc.columns, catalogued(metadata, resolveReader(kit, reader, {}), noParameters)),
              problems: isAddressKey(name) ? A.append(acc.problems, TableProblem.NameIsAKey({ name })) : acc.problems
            })
          }
        )
  )
)

// What `TablePreview.of` gives: the columns to preview are named next.
interface PreviewBuilder<Row> {
  readonly columns: <const Names extends A.NonEmptyReadonlyArray<ColumnName<Row>>>(
    ...names: Once<Names>
  ) => Preview<Row, Names>
}

const previewOf: {
  (kit: Kit): <Row>(metadata: Metadata<Row>) => PreviewBuilder<Row>
  <Row>(metadata: Metadata<Row>, kit: Kit): PreviewBuilder<Row>
} = dual(2, <Row>(metadata: Metadata<Row>, kit: Kit): PreviewBuilder<Row> => ({
  columns: <const Names extends A.NonEmptyReadonlyArray<ColumnName<Row>>>(...names: Once<Names>): Preview<Row, Names> =>
    makeTable(metadata, kit, resolveNamed(metadata, kit, names))
}))

const previewFromMetadata: {
  (kit: Kit): (objectType: ObjectType) => Preview<DynamicRow, ReadonlyArray<string>>
  (objectType: ObjectType, kit: Kit): Preview<DynamicRow, ReadonlyArray<string>>
} = dual(2, (objectType: ObjectType, kit: Kit): Preview<DynamicRow, ReadonlyArray<string>> => {
  const metadata = Metadata.fromObjectType(objectType, kit.valueTypes)
  return makeTable(
    metadata,
    kit,
    resolveNamed(
      metadata,
      kit,
      A.map(metadata.ordered, (reader) => reader.name)
    )
  )
})

/** The raw resolver path exercised by the before/after and malformed-row fixtures. */
export const TablePreview = {
  of: previewOf,
  fromMetadata: previewFromMetadata
}

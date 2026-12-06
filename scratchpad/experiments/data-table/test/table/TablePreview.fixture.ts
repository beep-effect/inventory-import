/**
 * Low-level fixtures for resolving rows and error cases outside a checked screen definition.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import { PropertyApiName } from "../../core/Identifier/Identifier.model.ts"
import type { ObjectType } from "../../core/ObjectType/ObjectType.model.ts"
import { checkFormat } from "../../core/ValueFormat/index.ts"
import { FormatParameters } from "../../table/FormatChoice.ts"
import type { Kit } from "../../table/Kit.ts"
import type { ColumnName, DynamicRow, Present } from "../../table/Metadata.ts"
import { Metadata } from "../../table/Metadata.ts"
import type { Override, ResolvedColumn } from "../../table/Resolve.ts"
import { resolve, resolveReader } from "../../table/Resolve.ts"
import type { Once, Table } from "../../table/Table.ts"
import { TableProblem, catalogued } from "../../table/Table.ts"
import { isAddressKey } from "../../table/TableAddress.ts"

interface Preview<Row, Names extends ReadonlyArray<ColumnName<Row>>> extends Table<Row, Names> {
  readonly column: {
    <K extends Names[number]>(override: Override<Row, Present<Row[K]>>): (name: K) => Preview<Row, Names>
    <K extends Names[number]>(name: K, override: Override<Row, Present<Row[K]>>): Preview<Row, Names>
  }
}

const noParameters = FormatParameters.make({})

// What an override's format breaks: a cell beside it, or the formats policy of the column's data type.
const formatProblems: {
  <Row, Value>(name: string, override: Override<Row, Value>): (metadata: Metadata<Row>) => ReadonlyArray<TableProblem>
  <Row, Value>(metadata: Metadata<Row>, name: string, override: Override<Row, Value>): ReadonlyArray<TableProblem>
} = dual(3, <Row, Value>(metadata: Metadata<Row>, name: string, override: Override<Row, Value>) =>
  O.match(O.fromUndefinedOr(override.format), {
    onNone: (): ReadonlyArray<TableProblem> => [],
    onSome: (rule) =>
      A.appendAll(
        P.isUndefined(override.cell) && P.isUndefined(override.named) ? [] : [TableProblem.CellAndFormat({ name })],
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
  <Row, Names extends ReadonlyArray<ColumnName<Row>>>(
    kit: Kit,
    named: Named<Row>
  ): (metadata: Metadata<Row>) => Preview<Row, Names>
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
            columns: A.map(named.columns, (column) => {
              if (column.property.name !== name) return column
              const resolved = resolve(kit, metadata, name, override)
              return O.match(O.fromUndefinedOr(override.formats), {
                onNone: () => catalogued(metadata, resolved, noParameters),
                onSome: (formats) => catalogued(metadata, resolved, formats)
              })
            }),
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

type ByColumns<Row> = {
  readonly columns: <const Names extends A.NonEmptyReadonlyArray<ColumnName<Row>>>(
    ...names: Once<Names>
  ) => Preview<Row, Names>
}

const of: {
  (kit: Kit): <Row>(metadata: Metadata<Row>) => ByColumns<Row>
  <Row>(metadata: Metadata<Row>, kit: Kit): ByColumns<Row>
} = dual(2, <Row>(metadata: Metadata<Row>, kit: Kit): ByColumns<Row> => ({
  columns: (...names) => makeTable(metadata, kit, resolveNamed(metadata, kit, names))
}))

const fromMetadata: {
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
export const TablePreview = { of, fromMetadata }

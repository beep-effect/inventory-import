/** Low-level fixtures for resolving rows and error cases outside a checked screen definition. */
import * as A from "effect/Array"
import * as O from "effect/Option"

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
  readonly column: <K extends Names[number]>(name: K, override: Override<Row, Present<Row[K]>>) => Preview<Row, Names>
}

const noParameters = FormatParameters.make({})

// What an override's format breaks: a cell beside it, or the formats policy of the column's data type.
const formatProblems = <Row, A>(
  metadata: Metadata<Row>,
  name: string,
  override: Override<Row, A>
): ReadonlyArray<TableProblem> =>
  O.match(O.fromUndefinedOr(override.format), {
    onNone: (): ReadonlyArray<TableProblem> => [],
    onSome: (rule) =>
      A.appendAll(
        override.cell === undefined && override.named === undefined ? [] : [TableProblem.CellAndFormat({ name })],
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

const makeTable = <Row, Names extends ReadonlyArray<ColumnName<Row>>>(
  metadata: Metadata<Row>,
  kit: Kit,
  named: Named<Row>
): Preview<Row, Names> => ({
  metadata,
  kit,
  shows: (name) => A.some(named.columns, (column) => column.property.name === name),
  columns: named.columns,
  problems: named.problems,
  column: (name, override) =>
    A.some(named.columns, (column) => column.property.name === name)
      ? makeTable(metadata, kit, {
          columns: A.map(named.columns, (column) =>
            column.property.name === name
              ? catalogued(metadata, resolve(kit, metadata, name, override), override.formats ?? noParameters)
              : column
          ),
          problems: A.appendAll(named.problems, formatProblems(metadata, name, override))
        })
      : makeTable(metadata, kit, {
          columns: named.columns,
          problems: A.append(named.problems, TableProblem.NotAColumn({ name }))
        })
})

interface Named<Row> {
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
  readonly problems: ReadonlyArray<TableProblem>
}

// The columns of the names, in order. A name the metadata lacks, or a name given before, makes no column and is said
// as a problem: a column is never dropped without a word.
const resolveNamed = <Row>(metadata: Metadata<Row>, kit: Kit, names: ReadonlyArray<string>): Named<Row> =>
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

/** The raw resolver path exercised by the before/after and malformed-row fixtures. */
export const TablePreview = {
  of: <Row>(metadata: Metadata<Row>, kit: Kit) => ({
    columns: <const Names extends A.NonEmptyReadonlyArray<ColumnName<Row>>>(
      ...names: Once<Names>
    ): Preview<Row, Names> => makeTable(metadata, kit, resolveNamed(metadata, kit, names))
  }),
  fromMetadata: (objectType: ObjectType, kit: Kit): Preview<DynamicRow, ReadonlyArray<string>> => {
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
  }
}

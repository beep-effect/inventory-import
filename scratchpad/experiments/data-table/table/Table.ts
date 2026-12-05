/**
 * The table: a metadata value, a kit, and the columns a screen names, each resolved once. Only the fields a table
 * names are columns; a run-time table shows every property of its object type, on the same path.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import type { ObjectType } from "../core/ObjectType/ObjectType.model.ts"
import type { FormatViolation } from "../core/ValueFormat/index.ts"
import { checkFormat, ValueFormat } from "../core/ValueFormat/index.ts"
import type { Checked } from "./Definition.rules.ts"
import { checkDefinition } from "./Definition.rules.ts"
import type { Kit } from "./Kit.ts"
import type { ColumnName, DynamicRow, Present } from "./Metadata.ts"
import { Metadata } from "./Metadata.ts"
import { FormatParameters } from "./FormatChoice.ts"
import { formatChoicesFor, keptInItsUnit } from "./FormatChoice.rules.ts"
import type { Override, ResolvedColumn } from "./Resolve.ts"
import { resolve, resolveReader } from "./Resolve.ts"
import { isAddressKey } from "./TableAddress.ts"
import { ColumnDrawing, DefinitionProblem } from "./TableDefinition.ts"

type Repeated<Names extends ReadonlyArray<string>, Seen extends string = never> = Names extends readonly [
  infer Head extends string,
  ...infer Rest extends ReadonlyArray<string>
]
  ? (Head extends Seen ? Head : never) | Repeated<Rest, Seen | Head>
  : never

/**
 * The names, each one that appears twice replaced by a sentence the checker prints: "sku is named twice". A list
 * whose length the checker cannot see (an array, not the names written out) is refused: its repeats cannot be read.
 *
 * @category type-level
 */
export type Once<Names extends ReadonlyArray<string>> = number extends Names["length"]
  ? A.NonEmptyReadonlyArray<"the columns are named one by one, in the call">
  : { readonly [I in keyof Names]: Names[I] extends Repeated<Names> ? `${Names[I]} is named twice` : Names[I] }

/**
 * What a table could not do as asked. Every table on a screen is tested to have none.
 *
 * @category models
 */
export type TableProblem = Data.TaggedEnum<{
  /** A name the metadata has no property of: no column was made for it. */
  NotAProperty: { readonly name: string }
  /** A name given again: the first stays, and the later one is dropped. */
  NamedTwice: { readonly name: string }
  /** An override of a name the table does not show: nothing changed. */
  NotAColumn: { readonly name: string }
  /** An override's format the column's data type does not admit, or whose sibling is missing or not text. */
  FormatRefused: { readonly name: string; readonly violation: FormatViolation }
  /** An override that gives both a cell (written or named) and a format: the cell draws, and the format is never used. */
  CellAndFormat: { readonly name: string }
  /**
   * A column named as one of the address's own keys (`group`, `sort`): its filter would be read as the view or the
   * query. The column is made; the name is said.
   */
  NameIsAKey: { readonly name: string }
}>

/**
 * Constructors and matchers of {@link TableProblem}.
 *
 * @category constructors
 */
export const TableProblem = Data.taggedEnum<TableProblem>()

/**
 * A table: the metadata, the kit, and its columns resolved in the order named. A plain value. `shows` takes a name,
 * so a table never stands in for one of more names: `column` can only refine a name the table was given.
 *
 * @category models
 */
export interface Table<Row, Names extends ReadonlyArray<ColumnName<Row>>> {
  readonly metadata: Metadata<Row>
  readonly kit: Kit
  /** Whether a name is among the table's columns. */
  readonly shows: (name: Names[number]) => boolean
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
  /** What the run time refused of the names: a name the metadata lacks, a name given twice, an override of none. */
  readonly problems: ReadonlyArray<TableProblem>
  /** Refines one named column on this screen; its cell receives `Row[K]` with absence removed, and the row. */
  readonly column: <K extends Names[number]>(name: K, override: Override<Row, Present<Row[K]>>) => Table<Row, Names>
}

/**
 * A table before its columns are named.
 *
 * @category models
 */
export interface TableBuilder<Row> {
  /** Names the columns, in order: at least one, each once, each a name the row has. */
  readonly columns: <const Names extends A.NonEmptyReadonlyArray<ColumnName<Row>>>(
    ...names: Once<Names>
  ) => Table<Row, Names>
}

const noParameters = FormatParameters.make({})

// A column with its catalogue: the choices its data type admits with the parameters declared for it, read against
// every property of the table, so a sibling that is missing or not text is never offered.
const catalogued = <Row>(
  metadata: Metadata<Row>,
  column: ResolvedColumn<Row>,
  parameters: FormatParameters
): ResolvedColumn<Row> => ({
  ...column,
  // A choice whose rule is the one Default reads as (the column's own format, else the rule its cell writes) draws as
  // Default does: it is left out, so no two entries read alike. A column whose own format reads a unit keeps only the
  // choices that keep it (`keptInItsUnit`).
  formats: A.filter(
    keptInItsUnit(formatChoicesFor(column.property, parameters, metadata.objectType.properties), column.format),
    (choice) => !O.exists(column.writes, (own) => sameRule(own, choice.rule))
  )
})

const sameRule = S.toEquivalence(ValueFormat)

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
): Table<Row, Names> => ({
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
            onNone: () => ({ columns: acc.columns, problems: A.append(acc.problems, TableProblem.NotAProperty({ name })) }),
            onSome: (reader) => ({
              columns: A.append(acc.columns, catalogued(metadata, resolveReader(kit, reader, {}), noParameters)),
              problems: isAddressKey(name) ? A.append(acc.problems, TableProblem.NameIsAKey({ name })) : acc.problems
            })
          }
        )
  )

type DefinitionTable<Row> = Result.Result<
  Table<Row, ReadonlyArray<ColumnName<Row>>>,
  A.NonEmptyReadonlyArray<DefinitionProblem>
>

const fromDefinition: {
  (kit: Kit, checked: Checked): <Row>(metadata: Metadata<Row>) => DefinitionTable<Row>
  <Row>(metadata: Metadata<Row>, kit: Kit, checked: Checked): DefinitionTable<Row>
} = dual(3, <Row>(metadata: Metadata<Row>, kit: Kit, checked: Checked): DefinitionTable<Row> => {
  const verified = checked.holdsFor(metadata, kit)
    ? Result.succeed(checked)
    : checkDefinition(checked.definition, metadata, kit)

  return Result.flatMap(verified, ({ definition, notes }) => {
    const columns = A.map(definition.columns, (column) =>
      O.match(A.findFirst(metadata.ordered, (reader) => reader.name === column.property), {
        onNone: (): Result.Result<ResolvedColumn<Row>, DefinitionProblem> =>
          Result.fail(DefinitionProblem.cases.ColumnNotInRow.make({ column: column.property })),
        onSome: (reader): Result.Result<ResolvedColumn<Row>, DefinitionProblem> => {
          const drawing = ColumnDrawing.match(column.drawing, {
            ByType: (): Result.Result<Override<Row, unknown>, DefinitionProblem> => Result.succeed({}),
            Format: ({ rule }): Result.Result<Override<Row, unknown>, DefinitionProblem> =>
              Result.succeed({ format: rule }),
            Cell: ({ name }): Result.Result<Override<Row, unknown>, DefinitionProblem> =>
              O.match(HashMap.get(kit.cells, name), {
                onNone: () => Result.fail(DefinitionProblem.cases.CellNotRegistered.make({ column: column.property, cell: name })),
                onSome: (named) => Result.succeed({ named })
              })
          })
          return Result.map(drawing, (draw) => {
            const { filters, metrics, groupings } = column.without
            const override: Override<Row, unknown> = {
              ...draw,
              ...O.match(column.label, { onNone: () => ({}), onSome: (label) => ({ label }) }),
              ...(A.isReadonlyArrayEmpty(filters) && A.isReadonlyArrayEmpty(metrics) && A.isReadonlyArrayEmpty(groupings)
                ? {} : { without: column.without })
            }
            return catalogued(metadata, resolveReader(kit, reader, override), column.parameters)
          })
        }
      })
    )
    return A.match(A.getFailures(columns), {
      onNonEmpty: (all) => Result.fail(all),
      onEmpty: () => Result.succeed(makeTable(metadata, kit, {
        columns: A.getSuccesses(columns),
        problems: A.map(notes, ({ column: name }) => TableProblem.NameIsAKey({ name }))
      }))
    })
  })
})

/**
 * Makes tables: `of` for a known row's metadata, `fromMetadata` for an object type known only at run time.
 *
 * @category constructors
 */
export const Table = {
  /** Constructs a table from a definition checked against this metadata and kit. */
  fromDefinition,

  /** The one path, for a known row's metadata and a run-time one alike. */
  of: <Row>(metadata: Metadata<Row>, kit: Kit): TableBuilder<Row> => ({
    columns: <const Names extends A.NonEmptyReadonlyArray<ColumnName<Row>>>(
      ...names: Once<Names>
    ): Table<Row, Names> => {
      const listed: ReadonlyArray<string> = names
      return makeTable<Row, Names>(metadata, kit, resolveNamed(metadata, kit, listed))
    }
  }),

  /** A table whose columns are known only at run time: every property of the object type, in its record's order. */
  fromMetadata: (objectType: ObjectType, kit: Kit): Table<DynamicRow, ReadonlyArray<string>> => {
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

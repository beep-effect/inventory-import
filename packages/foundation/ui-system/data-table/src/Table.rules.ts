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
import * as Struct from "effect/Struct"

import { ColumnAccess } from "@beep/table-schema/Edit"
import { FormatParameters } from "@beep/table-schema/FormatChoice"
import type { ObjectType } from "@beep/table-schema/ObjectType"
import type { PropertyOrdering } from "@beep/table-schema/Ordering"
import { TableKeep, isAddressKey } from "@beep/table-schema/TableAddress"
import {
  CellName,
  ColumnDrawing,
  ColumnOpening,
  DefinitionProblem,
  OfferRemovals,
  TableDefinition,
  TableOpening
} from "@beep/table-schema/TableDefinition"
import type { UntypedField } from "@beep/table-schema/UntypedField.schema"
import { ValueFormat } from "@beep/table-schema/ValueFormat"
import type { FormatViolation } from "@beep/table-schema/ValueFormatPolicy"

import type { Checked } from "./Definition.rules.ts"
import { checkDefinition } from "./Definition.rules.ts"
import { formatChoicesFor, keptInItsUnit } from "./FormatChoice.rules.ts"
import type { CellFor, CellsShape, Kit } from "./Kit.rules.ts"
import type { ColumnName, DynamicRow, Present } from "./Metadata.rules.ts"
import { Metadata } from "./Metadata.rules.ts"
import type { Override, ResolvedColumn } from "./Resolve.rules.ts"
import { resolveReader } from "./Resolve.rules.ts"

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
 * @category models
 */
export type Once<Names extends ReadonlyArray<string>> = number extends Names["length"]
  ? A.NonEmptyReadonlyArray<"the columns are named one by one, in the call">
  : { readonly [I in keyof Names]: Names[I] extends Repeated<Names> ? `${Names[I]} is named twice` : Names[I] }

export type TableProblem = Data.TaggedEnum<{
  /** A name the metadata has no property of: no column was made for it. */
  readonly NotAProperty: { readonly name: string }
  /** A name given again: the first stays, and the later one is dropped. */
  readonly NamedTwice: { readonly name: string }
  /** An override of a name the table does not show: nothing changed. */
  readonly NotAColumn: { readonly name: string }
  /** An override's format the column's data type does not admit, or whose sibling is missing or not text. */
  readonly FormatRefused: { readonly name: string; readonly violation: FormatViolation }
  /** An override that gives both a cell (written or named) and a format: the cell draws, and the format is never used. */
  readonly CellAndFormat: { readonly name: string }
  /**
   * A column named as one of the address's own keys (`group`, `sort`): its filter would be read as the view or the
   * query. The column is made; the name is said.
   */
  readonly NameIsAKey: { readonly name: string }
}>

/**
 * What a table could not do as asked. Every table on a screen is tested to have none.
 *
 * **Details**
 *
 * The value holds each case's constructor and the matchers.
 *
 * @category constructors
 */
export const TableProblem = Data.taggedEnum<TableProblem>()

export interface Table<Row, Names extends ReadonlyArray<ColumnName<Row>>> {
  readonly metadata: Metadata<Row>
  readonly kit: Kit
  /** Whether a name is among the table's columns. */
  readonly shows: (name: Names[number]) => boolean
  readonly columns: ReadonlyArray<ResolvedColumn<Row>>
  /** What the run time refused of the names: a name the metadata lacks, a name given twice, an override of none. */
  readonly problems: ReadonlyArray<TableProblem>
}

type ColumnOptions<Name extends string> = {
  readonly label?: string
  /** That the column's value may be changed in its cell; a column that does not say it reads. */
  readonly edit?: true
  readonly parameters?: FormatParameters
  readonly without?: Partial<Pick<OfferRemovals, "filters" | "metrics" | "groupings">>
  readonly opening?: Partial<
    Pick<ColumnOpening, "width" | "stepsAside" | "pin" | "plainHeading" | "filterKind" | "listed">
  >
} & ({ readonly cell?: Name; readonly format?: never } | { readonly cell?: never; readonly format: ValueFormat })

type OpeningOptions<Name extends string> = {
  readonly order?: ReadonlyArray<Omit<PropertyOrdering.Encoded, "property"> & { readonly property: Name }>
  readonly quickFacets?: ReadonlyArray<Name>
  readonly rangeFilters?: ReadonlyArray<Name>
  readonly alwaysShown?: ReadonlyArray<Name>
}

interface DefinitionBuilder<Row, Names extends ReadonlyArray<ColumnName<Row>>, Cells extends CellsShape> {
  /** Refines a shown column. A named cell must draw every present value the column holds. */
  readonly column: {
    <K extends Names[number]>(
      options: ColumnOptions<CellFor<Cells, Present<Row[NoInfer<K>]>>>
    ): (name: K) => DefinitionBuilder<Row, Names, Cells>
    <K extends Names[number]>(
      name: K,
      options: ColumnOptions<CellFor<Cells, Present<Row[NoInfer<K>]>>>
    ): DefinitionBuilder<Row, Names, Cells>
  }
  /** Where the query and view are kept. */
  readonly keep: (keep: TableKeep) => DefinitionBuilder<Row, Names, Cells>
  /** Initial order, toolbar controls, and columns kept visible. */
  readonly opening: (options: OpeningOptions<Names[number]>) => DefinitionBuilder<Row, Names, Cells>
  /** The schema and row checks run when the definition is read. */
  readonly definition: Result.Result<Checked, A.NonEmptyReadonlyArray<DefinitionProblem>>
}

/**
 * A typed definition before the columns are named.
 *
 * @category models
 */
export interface TableBuilder<Row, Cells extends CellsShape> {
  /** Names the columns in display order, at least one, each once and each a name the row has. */
  readonly columns: <const Names extends A.NonEmptyReadonlyArray<ColumnName<Row>>>(
    ...names: Once<Names>
  ) => DefinitionBuilder<Row, Names, Cells>
}

const defaultKeep = TableKeep.cases.Local.make({})
const defaultOpening = ColumnOpening.make({})
const defaultRemovals = OfferRemovals.make({})
const byType = ColumnDrawing.cases.ByType.make({})
const decodeCellName = S.decodeUnknownResult(CellName)
const decodeBuilder = S.decodeUnknownResult(S.toType(TableDefinition), { errors: "all", onExcessProperty: "error" })

const definitionBuilder: {
  <Cells extends CellsShape>(
    kit: Kit<Cells>,
    names: ReadonlyArray<string>,
    columns: HashMap.HashMap<string, ColumnOptions<string>>,
    keep: TableKeep,
    opening: OpeningOptions<string>
  ): <Row, Names extends ReadonlyArray<ColumnName<Row>>>(
    metadata: Metadata<Row>
  ) => DefinitionBuilder<Row, Names, Cells>
  <Row, Names extends ReadonlyArray<ColumnName<Row>>, Cells extends CellsShape>(
    metadata: Metadata<Row>,
    kit: Kit<Cells>,
    names: ReadonlyArray<string>,
    columns: HashMap.HashMap<string, ColumnOptions<string>>,
    keep: TableKeep,
    opening: OpeningOptions<string>
  ): DefinitionBuilder<Row, Names, Cells>
} = dual(
  6,
  <Row, Names extends ReadonlyArray<ColumnName<Row>>, Cells extends CellsShape>(
    metadata: Metadata<Row>,
    kit: Kit<Cells>,
    names: ReadonlyArray<string>,
    columns: HashMap.HashMap<string, ColumnOptions<string>>,
    keep: TableKeep,
    opening: OpeningOptions<string>
  ): DefinitionBuilder<Row, Names, Cells> => ({
    column: dual(2, (name: string, options: ColumnOptions<string>): DefinitionBuilder<Row, Names, Cells> =>
      definitionBuilder(metadata, kit, names, HashMap.set(columns, name, options), keep, opening)
    ),
    keep: (next) => definitionBuilder(metadata, kit, names, columns, next, opening),
    opening: (next) => definitionBuilder(metadata, kit, names, columns, keep, next),
    get definition() {
      const unknownColumns = columns.pipe(
        HashMap.keys,
        A.filter((name) => !A.contains(names, name))
      )
      // Each named cell is checked first, so the columns below are made with their checks on.
      const badCells = columns.pipe(
        HashMap.values,
        A.fromIterable,
        A.map((options) =>
          O.flatMap(O.fromUndefinedOr(options.cell), (cell) =>
            Result.match(decodeCellName(cell), {
              onFailure: (error) => O.some(error.message),
              onSuccess: () => O.none<string>()
            })
          )
        ),
        A.getSomes
      )
      if (A.isReadonlyArrayNonEmpty(badCells)) {
        return Result.fail(A.map(badCells, (issue) => DefinitionProblem.cases.NotADefinition.make({ issue })))
      }
      if (A.isReadonlyArrayNonEmpty(unknownColumns)) {
        return Result.fail(
          A.of(
            DefinitionProblem.cases.NotADefinition.make({
              issue: `Column options name columns the definition does not show: ${A.join(unknownColumns, ", ")}`
            })
          )
        )
      }
      const input = {
        objectType: metadata.objectType.apiName,
        keep,
        derived: metadata.derived,
        columns: A.map(names, (property) => {
          const columnWith = (options: ColumnOptions<string>) => {
            const rule = O.fromUndefinedOr(options.format)
            return {
              property,
              label: O.fromUndefinedOr(options.label),
              access: options.edit === true ? ColumnAccess.Enum.Edits : ColumnAccess.Enum.Reads,
              drawing: O.match(O.fromUndefinedOr(options.cell), {
                onNone: () =>
                  O.match(rule, {
                    onNone: () => byType,
                    onSome: (format) => ColumnDrawing.cases.Format.make({ rule: format })
                  }),
                onSome: (cell) => ({
                  // The name was checked above; the definition's decode below refuses a format beside it.
                  ...ColumnDrawing.cases.Cell.make({ name: CellName.make(cell) }),
                  ...O.match(rule, { onNone: () => ({}), onSome: (format) => ({ rule: format }) })
                })
              }),
              // Each parameter left out takes its schema's starting value.
              parameters: O.match(O.fromUndefinedOr(options.parameters), {
                onNone: () => noParameters,
                onSome: (given) => FormatParameters.make(Struct.assign(noParameters, given))
              }),
              without: O.match(O.fromUndefinedOr(options.without), {
                onNone: () => defaultRemovals,
                onSome: (given) => Struct.assign(defaultRemovals, given)
              }),
              opening: O.match(O.fromUndefinedOr(options.opening), {
                onNone: () => defaultOpening,
                onSome: (given) => Struct.assign(defaultOpening, given)
              })
            }
          }
          // A column given no options takes none.
          return columns.pipe(HashMap.get(property), O.match({ onNone: () => columnWith({}), onSome: columnWith }))
        }),
        opening: Struct.assign(TableOpening.make({}), {
          ...opening,
          order: O.match(O.fromUndefinedOr(opening.order), {
            onNone: () => [],
            onSome: (order) =>
              A.map(order, ({ property, direction }) => ({ property, direction: O.fromUndefinedOr(direction) }))
          })
        })
      }
      return decodeBuilder(input).pipe(
        Result.mapError((error) => A.of(DefinitionProblem.cases.NotADefinition.make({ issue: error.message }))),
        Result.flatMap(checkDefinition(metadata, kit))
      )
    }
  })
)

const noParameters = FormatParameters.make({})

/**
 * Attaches the format choices admitted by the column's type, its parameters and the row's fields.
 *
 * @category combinators
 */
export const catalogued: {
  /**
   * Data-last: the column and the parameters first, for a pipe from the metadata.
   *
   * **Example** (A number column is given its format choices)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { FormatParameters } from "@beep/table-schema/FormatChoice"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   * import { catalogued } from "@inventory/data-table/Table.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String, quantity: S.Finite })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * pipe(
   *   metadata,
   *   Result.getSuccess,
   *   O.flatMap((found) =>
   *     pipe(
   *       A.findFirst(found.ordered, (reader) => reader.name === "quantity"),
   *       O.map((reader) => pipe(found, catalogued(resolveReader(floorKit, reader, {}), FormatParameters.make({}))))
   *     )
   *   ),
   *   O.exists((column) => A.isReadonlyArrayNonEmpty(column.formats))
   * ) // => true
   * ```
   */
  <Row>(column: ResolvedColumn<Row>, parameters: FormatParameters): (metadata: Metadata<Row>) => ResolvedColumn<Row>
  /**
   * Data-first: the metadata, the column and the parameters.
   *
   * **Example** (A text column has no format to choose)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { FormatParameters } from "@beep/table-schema/FormatChoice"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { resolveReader } from "@inventory/data-table/Resolve.rules"
   * import { catalogued } from "@inventory/data-table/Table.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * pipe(
   *   metadata,
   *   Result.getSuccess,
   *   O.flatMap((found) =>
   *     pipe(
   *       A.findFirst(found.ordered, (reader) => reader.name === "name"),
   *       O.map((reader) => catalogued(found, resolveReader(floorKit, reader, {}), FormatParameters.make({})))
   *     )
   *   ),
   *   O.map((column) => column.formats.length)
   * ) // => O.some(0)
   * ```
   */
  <Row>(metadata: Metadata<Row>, column: ResolvedColumn<Row>, parameters: FormatParameters): ResolvedColumn<Row>
} = dual(
  3,
  <Row>(metadata: Metadata<Row>, column: ResolvedColumn<Row>, parameters: FormatParameters): ResolvedColumn<Row> => ({
    ...column,
    // A choice whose rule is the one Default reads as (the column's own format, else the rule its cell writes) draws as
    // Default does: it is left out, so no two entries read alike. A column whose own format reads a unit keeps only the
    // choices that keep it (`keptInItsUnit`).
    formats: A.filter(
      keptInItsUnit(formatChoicesFor(column.property, parameters, metadata.objectType.properties), column.format),
      (choice) => !O.exists(column.writes, (own) => sameRule(own, choice.rule))
    )
  })
)

const sameRule = S.toEquivalence(ValueFormat)

/**
 * A materialized table with the definition that produced it.
 *
 * @category models
 */
export interface DefinedTable<Row> extends Table<Row, ReadonlyArray<ColumnName<Row>>> {
  readonly definition: TableDefinition
}

type DefinitionTable<Row> = Result.Result<DefinedTable<Row>, A.NonEmptyReadonlyArray<DefinitionProblem>>

const fromDefinition: {
  (kit: Kit, checked: Checked): <Row>(metadata: Metadata<Row>) => DefinitionTable<Row>
  <Row>(metadata: Metadata<Row>, kit: Kit, checked: Checked): DefinitionTable<Row>
} = dual(3, <Row>(metadata: Metadata<Row>, kit: Kit, checked: Checked): DefinitionTable<Row> => {
  const verified = checked.holdsFor(metadata, kit)
    ? Result.succeed(checked)
    : checkDefinition(checked.definition, metadata, kit)

  return Result.flatMap(verified, ({ definition, notes }) => {
    const columns = A.map(definition.columns, (column) =>
      O.match(
        A.findFirst(metadata.ordered, (reader) => reader.name === column.property),
        {
          onNone: (): Result.Result<ResolvedColumn<Row>, DefinitionProblem> =>
            Result.fail(DefinitionProblem.cases.ColumnNotInRow.make({ column: column.property })),
          onSome: (reader): Result.Result<ResolvedColumn<Row>, DefinitionProblem> => {
            const drawing = ColumnDrawing.match(column.drawing, {
              ByType: (): Result.Result<Override<Row, unknown>, DefinitionProblem> => Result.succeed({}),
              Format: ({ rule }): Result.Result<Override<Row, unknown>, DefinitionProblem> =>
                Result.succeed({ format: rule }),
              Cell: ({ name }): Result.Result<Override<Row, unknown>, DefinitionProblem> =>
                kit.cells.pipe(
                  HashMap.get(name),
                  O.match({
                    onNone: () =>
                      Result.fail(
                        DefinitionProblem.cases.CellNotRegistered.make({ column: column.property, cell: name })
                      ),
                    onSome: (named) => Result.succeed({ named })
                  })
                )
            })
            return Result.map(drawing, (draw) => {
              const { filters, metrics, groupings } = column.without
              const override: Override<Row, unknown> = {
                ...draw,
                ...O.match(column.label, { onNone: () => ({}), onSome: (label) => ({ label }) }),
                ...(ColumnAccess.is.Edits(column.access) ? { edit: true as const } : {}),
                ...(A.isReadonlyArrayEmpty(filters) &&
                A.isReadonlyArrayEmpty(metrics) &&
                A.isReadonlyArrayEmpty(groupings)
                  ? {}
                  : { without: column.without })
              }
              return catalogued(metadata, resolveReader(kit, reader, override), column.parameters)
            })
          }
        }
      )
    )
    return A.match(A.getFailures(columns), {
      onNonEmpty: (all) => Result.fail(all),
      onEmpty: () => {
        const resolved = A.getSuccesses(columns)
        return Result.succeed({
          metadata,
          kit,
          definition,
          shows: (name) => A.some(resolved, (column) => column.property.name === name),
          columns: resolved,
          problems: A.map(notes, ({ column: name }) => TableProblem.NameIsAKey({ name }))
        })
      }
    })
  })
})

const tableOf: {
  <Cells extends CellsShape>(kit: Kit<Cells>): <Row>(metadata: Metadata<Row>) => TableBuilder<Row, Cells>
  <Row, Cells extends CellsShape>(metadata: Metadata<Row>, kit: Kit<Cells>): TableBuilder<Row, Cells>
} = dual(2, <Row, Cells extends CellsShape>(metadata: Metadata<Row>, kit: Kit<Cells>): TableBuilder<Row, Cells> => ({
  columns: <const Names extends A.NonEmptyReadonlyArray<ColumnName<Row>>>(
    ...names: Once<Names>
  ): DefinitionBuilder<Row, Names, Cells> => definitionBuilder(metadata, kit, names, HashMap.empty(), defaultKeep, {})
}))

const tableFromMetadata: {
  (kit: Kit): (objectType: ObjectType) => Table<DynamicRow, ReadonlyArray<string>>
  (objectType: ObjectType, kit: Kit): Table<DynamicRow, ReadonlyArray<string>>
} = dual(2, (objectType: ObjectType, kit: Kit): Table<DynamicRow, ReadonlyArray<string>> => {
  const metadata = Metadata.fromObjectType(objectType, kit.valueTypes)
  const columns = A.map(metadata.ordered, (reader) =>
    catalogued(metadata, resolveReader(kit, reader, {}), noParameters)
  )
  return {
    metadata,
    kit,
    shows: (name) => A.some(columns, (column) => column.property.name === name),
    columns,
    problems: A.map(
      A.filter(metadata.ordered, ({ name }) => isAddressKey(name)),
      ({ name }) => TableProblem.NameIsAKey({ name })
    )
  }
})

/**
 * A table: the metadata, the kit, and its columns resolved in the order named. A plain value. `shows` takes a name,
 * so a table never stands in for one of more names: `column` can only refine a name the table was given.
 *
 * **Details**
 *
 * Makes tables: `of` for a known row's metadata, `fromMetadata` for an object type known only at run time.
 *
 * @category constructors
 */
export const Table = {
  /** Constructs a table from a definition checked against this metadata and kit. */
  fromDefinition,
  /** Starts a typed definition for a known row. */
  of: tableOf,

  /** A table whose columns are known only at run time: every property of its object type, in its record's order. */
  fromMetadata: tableFromMetadata
}

/**
 * Why a table could not be built: its row has fields the adapter cannot type, or its definition fails the check.
 *
 * @category models
 */
export type BuildFailure = Data.TaggedEnum<{
  readonly Untyped: { readonly fields: A.NonEmptyReadonlyArray<UntypedField> }
  readonly InvalidDefinition: { readonly problems: A.NonEmptyReadonlyArray<DefinitionProblem> }
}>

/**
 * Builds and tells apart the failures of building a table.
 *
 * @category constructors
 */
export const BuildFailure = Data.taggedEnum<BuildFailure>()

/**
 * Reads a row's metadata, checks the authored definition, and materializes it through {@link Table.fromDefinition}.
 *
 * @category constructors
 */
export const withDefinition: {
  /**
   * Data-last: the kit and the check first, for a pipe from the metadata.
   *
   * **Example** (Build the table a definition describes)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnDefinition, TableDefinition } from "@beep/table-schema/TableDefinition"
   * import { checkDefinition } from "@inventory/data-table/Definition.rules"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { withDefinition } from "@inventory/data-table/Table.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * const table = pipe(
   *   metadata,
   *   withDefinition(floorKit, (found: Metadata<typeof Item.Type>) =>
   *     checkDefinition(
   *       TableDefinition.make({
   *         objectType: found.objectType.apiName,
   *         columns: [ColumnDefinition.make({ property: PropertyApiName.make("sku"), access: "Reads" })]
   *       }),
   *       found,
   *       floorKit
   *     )
   *   )
   * )
   * Result.map(table, (built) => built.definition.columns.length) // => Result.succeed(1)
   * ```
   */
  <Row>(
    kit: Kit,
    build: (metadata: Metadata<Row>) => Result.Result<Checked, A.NonEmptyReadonlyArray<DefinitionProblem>>
  ): (
    metadata: Result.Result<Metadata<Row>, A.NonEmptyReadonlyArray<UntypedField>>
  ) => Result.Result<DefinedTable<Row>, BuildFailure>
  /**
   * Data-first: the metadata, the kit and the check.
   *
   * **Example** (A definition for another row is refused)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as O from "effect/Option"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { ObjectTypeApiName, PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnDefinition, TableDefinition } from "@beep/table-schema/TableDefinition"
   * import { checkDefinition } from "@inventory/data-table/Definition.rules"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { withDefinition } from "@inventory/data-table/Table.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * const definition = TableDefinition.make({
   *   objectType: ObjectTypeApiName.make("Order"),
   *   columns: [ColumnDefinition.make({ property: PropertyApiName.make("sku"), access: "Reads" })]
   * })
   * const table = withDefinition(metadata, floorKit, (found) => checkDefinition(definition, found, floorKit))
   * pipe(table, Result.getFailure, O.map((failure) => failure._tag)) // => O.some("InvalidDefinition")
   * ```
   */
  <Row>(
    metadata: Result.Result<Metadata<Row>, A.NonEmptyReadonlyArray<UntypedField>>,
    kit: Kit,
    build: (metadata: Metadata<Row>) => Result.Result<Checked, A.NonEmptyReadonlyArray<DefinitionProblem>>
  ): Result.Result<DefinedTable<Row>, BuildFailure>
} = dual(
  3,
  <Row>(
    metadata: Result.Result<Metadata<Row>, A.NonEmptyReadonlyArray<UntypedField>>,
    kit: Kit,
    build: (metadata: Metadata<Row>) => Result.Result<Checked, A.NonEmptyReadonlyArray<DefinitionProblem>>
  ): Result.Result<DefinedTable<Row>, BuildFailure> =>
    metadata.pipe(
      Result.mapError((fields) => BuildFailure.Untyped({ fields })),
      Result.flatMap((row) =>
        build(row).pipe(
          Result.flatMap((checked) => Table.fromDefinition(row, kit, checked)),
          Result.mapError((problems) => BuildFailure.InvalidDefinition({ problems }))
        )
      )
    )
)

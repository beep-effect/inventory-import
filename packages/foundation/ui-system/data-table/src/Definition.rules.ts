/**
 * Checks a table definition against its row and kit before it may be used to build a table.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { NumericKind } from "@beep/table-schema/DataTypeValues"
import { ColumnAccess } from "@beep/table-schema/Edit"
import type { PropertyApiName } from "@beep/table-schema/Identifier"
import type { ObjectType } from "@beep/table-schema/ObjectType"
import type { Offers } from "@beep/table-schema/Offers"
import { orderable } from "@beep/table-schema/OrderingPolicy"
import type { PropertyDefinition } from "@beep/table-schema/Property"
import { PropertyType } from "@beep/table-schema/Property"
import { isAddressKey } from "@beep/table-schema/TableAddress"
import type { ColumnDefinition, DerivedProperty } from "@beep/table-schema/TableDefinition"
import { ColumnDrawing, DefinitionNote, DefinitionProblem, TableDefinition } from "@beep/table-schema/TableDefinition"
import { PropertyOrConstant } from "@beep/table-schema/ValueFormat"
import { checkFormat, checkFormatSibling } from "@beep/table-schema/ValueFormatPolicy"

import type { HeldField } from "./Classify.rules.ts"
import { heldMismatch, heldRepresentation } from "./Classify.rules.ts"
import { editorOf } from "./EditPolicy.rules.ts"
import type { CellEntry, Kit } from "./Kit.rules.ts"
import { conditionKindOf } from "./QueryEdit.rules.ts"
import { inheritedOffers } from "./Resolve.rules.ts"
import { EditorKind } from "./values/EditorKind.value.ts"

/**
 * The facts about a row that a definition reads from its metadata.
 *
 * @category models
 */
export interface RowFacts {
  readonly objectType: ObjectType
  readonly derived: ReadonlyArray<DerivedProperty>
  readonly held: Readonly<Record<PropertyApiName, HeldField>>
}

class Checked {
  readonly #row: RowFacts
  readonly #kit: Kit
  readonly definition: TableDefinition
  readonly notes: ReadonlyArray<DefinitionNote>

  constructor(definition: TableDefinition, row: RowFacts, kit: Kit, notes: ReadonlyArray<DefinitionNote>) {
    this.definition = definition
    this.#row = row
    this.#kit = kit
    this.notes = notes
  }

  /** Whether this is the same context that was checked. */
  readonly holdsFor: {
    (kit: Kit): (row: RowFacts) => boolean
    (row: RowFacts, kit: Kit): boolean
  } = dual(2, (row: RowFacts, kit: Kit): boolean => this.#row === row && this.#kit === kit)
}

/**
 * A definition checked against a specific row and kit, with the notes that do not refuse it.
 *
 * @category models
 */
export type { Checked }

type Problems = ReadonlyArray<DefinitionProblem>
type CheckResult = Result.Result<Checked, A.NonEmptyReadonlyArray<DefinitionProblem>>

const problem = DefinitionProblem.cases
const samePropertyType = S.toEquivalence(PropertyType)

// Two derivations said and applied, one missing the same as another missing.
const sameDerivation = O.makeEquivalence<unknown>((a, b) => a === b)

const derivedProblems: {
  (row: RowFacts): (definition: TableDefinition) => Problems
  (definition: TableDefinition, row: RowFacts): Problems
} = dual(2, (definition: TableDefinition, row: RowFacts): Problems => {
  const saidByName = R.fromEntries(A.map(definition.derived, ({ property, derivation }) => [property, derivation]))
  const appliedByName = R.fromEntries(A.map(row.derived, ({ property, derivation }) => [property, derivation]))
  return A.flatMap(A.dedupe(A.appendAll(R.keys(saidByName), R.keys(appliedByName))), (property) => {
    const said = R.get(saidByName, property)
    const applied = R.get(appliedByName, property)
    return sameDerivation(said, applied) ? [] : [problem.DerivedDiffers.make({ property, said, applied })]
  })
})

const cellProblems: {
  (type: PropertyType, entry: CellEntry, row: RowFacts): (column: PropertyApiName) => Problems
  (column: PropertyApiName, type: PropertyType, entry: CellEntry, row: RowFacts): Problems
} = dual(4, (column: PropertyApiName, type: PropertyType, entry: CellEntry, row: RowFacts): Problems => [
  ...(samePropertyType(type, entry.type)
    ? []
    : [problem.CellForAnotherType.make({ column, cell: entry.name, registered: entry.type, property: type })]),
  ...A.flatMap(entry.reads, ({ field, type: expected, presence: expectedPresence, held: wanted }) =>
    O.match(R.get(row.objectType.properties, field), {
      onNone: (): Problems => [problem.CellReadsMissing.make({ column, cell: entry.name, field })],
      onSome: ({ dataType: actual, presence: actualPresence }): Problems => {
        // A field whose held shape the row does not declare is compared as "Unknown".
        const against = (found: HeldField): Problems => {
          const mismatch =
            samePropertyType(actual, expected) && (actualPresence !== "Optional" || expectedPresence === "Optional")
              ? heldMismatch(wanted, found, expected, [])
              : O.some({ expectedHeld: heldRepresentation(wanted), actualHeld: heldRepresentation(found), path: [] })
          return mismatch.pipe(
            O.toArray,
            A.map((held) =>
              problem.CellReadIncompatible.make({
                column,
                cell: entry.name,
                field,
                expected,
                actual,
                expectedPresence,
                actualPresence,
                ...held
              })
            )
          )
        }
        return R.get(row.held, field).pipe(O.match({ onNone: () => against("Unknown"), onSome: against }))
      }
    })
  )
])

// Whether a column offers a range filter, read from its definition, the filters its kit offers and how it opens.
type RangeOffer = {
  (offered: Offers["filters"], opening: ColumnDefinition["opening"]): (definition: PropertyDefinition) => boolean
  (definition: PropertyDefinition, offered: Offers["filters"], opening: ColumnDefinition["opening"]): boolean
}

const rangeOffer = (
  body: (
    ...column: [definition: PropertyDefinition, offered: Offers["filters"], opening: ColumnDefinition["opening"]]
  ) => boolean
): RangeOffer => dual(3, body)

// A date column offers its range filter (the calendar) when its kit offers DateRange and its filter reads dates.
const dateRangeOffered: RangeOffer = rangeOffer(
  (definition, offered, opening): boolean =>
    A.contains(offered, "DateRange") &&
    O.match(opening.filterKind, {
      onNone: () => conditionKindOf(definition) === "Date",
      onSome: (kind) => kind === "Date"
    })
)

// Whether a column can take a range filter: a date's calendar, or a number's slider where its kit offers Range.
const rangeOffered: RangeOffer = rangeOffer((definition, offered, opening): boolean =>
  PropertyType.guards.Date(definition.dataType)
    ? dateRangeOffered(definition, offered, opening)
    : A.contains(NumericKind.literals, definition.dataType.type) && A.contains(offered, "Range")
)

// A list of plain values lists its values where its kit offers Contains; a list of lists or of structs never does.
const elementsListed: {
  (offered: Offers["filters"]): (elementType: PropertyType) => boolean
  (elementType: PropertyType, offered: Offers["filters"]): boolean
} = dual(
  2,
  (elementType: PropertyType, offered: Offers["filters"]): boolean =>
    !PropertyType.guards.Array(elementType) &&
    !PropertyType.guards.Struct(elementType) &&
    A.contains(offered, "Contains")
)

// Whether a column's menus can list its values with counts: a list's elements, or any facet but a struct.
const listOffered: {
  (offered: Offers["filters"], facet: boolean): (type: PropertyType) => boolean
  (type: PropertyType, offered: Offers["filters"], facet: boolean): boolean
} = dual(3, (type: PropertyType, offered: Offers["filters"], facet: boolean): boolean =>
  PropertyType.guards.Array(type)
    ? elementsListed(type.elementType, offered)
    : !PropertyType.guards.Struct(type) && facet
)

// The problem an opening makes when it asks a column for what the column does not give.
const refusedWhen: {
  (given: boolean, make: () => DefinitionProblem): (asked: boolean) => Problems
  (asked: boolean, given: boolean, make: () => DefinitionProblem): Problems
} = dual(3, (asked: boolean, given: boolean, make: () => DefinitionProblem): Problems =>
  asked && !given ? [make()] : []
)

const columnProblems: {
  (
    definition: PropertyDefinition,
    row: RowFacts,
    kit: Kit,
    tableOpening: TableDefinition["opening"]
  ): (specification: ColumnDefinition) => Problems
  (
    specification: ColumnDefinition,
    definition: PropertyDefinition,
    row: RowFacts,
    kit: Kit,
    tableOpening: TableDefinition["opening"]
  ): Problems
} = dual(
  5,
  (
    specification: ColumnDefinition,
    definition: PropertyDefinition,
    row: RowFacts,
    kit: Kit,
    tableOpening: TableDefinition["opening"]
  ): Problems => {
    const { property: column, parameters, without, opening, drawing } = specification
    const properties = row.objectType.properties
    const type = definition.dataType
    const dataType = type.type
    const inherited = inheritedOffers(kit, definition)
    const offered = A.filter(inherited.filters, (input) => !A.contains(without.filters, input))
    const facet = A.contains(offered, "Facet")
    const range = rangeOffered(definition, offered, opening)
    const listed = listOffered(type, offered, facet)
    const parameterSiblings = A.flatMap(
      A.getSomes([
        parameters.currency,
        parameters.unit,
        parameters.standardUnit,
        parameters.zone,
        O.flatMap(parameters.affix, (affix) => affix.prefix),
        O.flatMap(parameters.affix, (affix) => affix.postfix)
      ]),
      (source) => (PropertyOrConstant.guards.PropertyType(source) ? [source.propertyApiName] : [])
    )

    return [
      ...ColumnDrawing.match(drawing, {
        ByType: (): Problems => [],
        Format: ({ rule }): Problems =>
          A.map(checkFormat(rule, { name: column, type }, properties), (violation) =>
            problem.FormatRefused.make({ column, violation })
          ),
        Cell: ({ name }): Problems =>
          kit.cells.pipe(
            HashMap.get(name),
            O.match({
              onNone: () => [problem.CellNotRegistered.make({ column, cell: name })],
              onSome: (entry) => cellProblems(column, type, entry, row)
            })
          )
      }),
      ...A.map(A.flatMap(parameterSiblings, checkFormatSibling(column, properties)), (violation) =>
        problem.ParameterRefused.make({ column, violation })
      ),
      ...A.flatMap(O.toArray(opening.filterKind), (kind) =>
        kind === conditionKindOf(definition) || (kind === "Select" && facet)
          ? []
          : [problem.FilterKindNotFor.make({ column, kind, dataType })]
      ),
      ...refusedWhen(A.contains(tableOpening.rangeFilters, column), range, () =>
        problem.RangeFilterNotFor.make({ column, dataType })
      ),
      ...refusedWhen(A.contains(tableOpening.quickFacets, column), facet, () =>
        problem.QuickFacetNotFor.make({ column, dataType })
      ),
      ...refusedWhen(opening.listed, listed, () => problem.ListedNotFor.make({ column, dataType })),
      ...A.map(
        [
          ...A.filter(without.filters, (offer) => !A.contains(inherited.filters, offer)),
          ...A.filter(without.metrics, (offer) => !A.contains(inherited.metrics, offer)),
          ...A.filter(without.groupings, (offer) => !A.contains(inherited.groupings, offer))
        ],
        (offer) => problem.RemovalNotOffered.make({ column, offer })
      )
    ]
  }
)

// A column marked to edit: never a property a named derivation works out (a value the row already holds may edit),
// and never one whose data type the editing policy gives no editor.
const editProblems: {
  (
    definition: PropertyDefinition,
    derived: ReadonlyArray<PropertyApiName>
  ): (specification: ColumnDefinition) => Problems
  (specification: ColumnDefinition, definition: PropertyDefinition, derived: ReadonlyArray<PropertyApiName>): Problems
} = dual(
  3,
  (
    specification: ColumnDefinition,
    definition: PropertyDefinition,
    derived: ReadonlyArray<PropertyApiName>
  ): Problems => {
    const column = specification.property
    return ColumnAccess.is.Edits(specification.access)
      ? [
          ...(A.contains(derived, column) ? [problem.DerivedDoesNotEdit.make({ column })] : []),
          ...(EditorKind.is.None(editorOf(definition))
            ? [problem.KindDoesNotEdit.make({ column, dataType: definition.dataType.type })]
            : [])
        ]
      : []
  }
)

/**
 * Holds a definition against its row and kit and collects every incompatibility.
 *
 * @category constructors
 */
export const checkDefinition: {
  /**
   * Data-last: the row and the kit first, for a pipe from the definition.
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
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * const definition = TableDefinition.make({
   *   objectType: ObjectTypeApiName.make("Order"),
   *   columns: [ColumnDefinition.make({ property: PropertyApiName.make("sku"), access: "Reads" })]
   * })
   * pipe(
   *   metadata,
   *   Result.getSuccess,
   *   O.flatMap((found) => pipe(definition, checkDefinition(found, floorKit), Result.getFailure)),
   *   O.map((problems) => problems[0]._tag)
   * ) // => O.some("ForAnotherRow")
   * ```
   */
  (row: RowFacts, kit: Kit): (definition: TableDefinition) => CheckResult
  /**
   * Data-first: the definition, the row and the kit.
   *
   * **Example** (A plain column of the row passes)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { ColumnDefinition, TableDefinition } from "@beep/table-schema/TableDefinition"
   * import { checkDefinition } from "@inventory/data-table/Definition.rules"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * Result.map(metadata, (found) => {
   *   const definition = TableDefinition.make({
   *     objectType: found.objectType.apiName,
   *     columns: [ColumnDefinition.make({ property: PropertyApiName.make("sku"), access: "Reads" })]
   *   })
   *   return Result.isSuccess(checkDefinition(definition, found, floorKit))
   * }) // => Result.succeed(true)
   * ```
   */
  (definition: TableDefinition, row: RowFacts, kit: Kit): CheckResult
} = dual(3, (definition: TableDefinition, row: RowFacts, kit: Kit): CheckResult => {
  const properties = row.objectType.properties
  const derived = A.map(A.appendAll(definition.derived, row.derived), ({ property }) => property)
  const problems = [
    ...(definition.objectType === row.objectType.apiName
      ? []
      : [problem.ForAnotherRow.make({ objectType: definition.objectType, row: row.objectType.apiName })]),
    ...derivedProblems(definition, row),
    ...A.flatMap(definition.columns, (column) =>
      O.match(R.get(properties, column.property), {
        onNone: (): Problems => [problem.ColumnNotInRow.make({ column: column.property })],
        onSome: (property) => [
          ...columnProblems(column, property, row, kit, definition.opening),
          ...editProblems(column, property, derived)
        ]
      })
    ),
    ...A.flatMap(definition.opening.order, ({ property: column }) =>
      O.exists(R.get(properties, column), (property) => !orderable[property.dataType.type])
        ? [problem.OrderUnsortable.make({ column })]
        : []
    )
  ]
  return A.match(problems, {
    onNonEmpty: (all) => Result.fail(all),
    onEmpty: () =>
      Result.succeed(
        new Checked(
          definition,
          row,
          kit,
          A.flatMap(definition.columns, ({ property }) =>
            isAddressKey(property) ? [DefinitionNote.cases.NameIsAKey.make({ column: property })] : []
          )
        )
      )
  })
})

/**
 * Whether a table's definition marks a column to edit: such a table is an ARIA grid, and a table whose columns all read
 * stays a plain table (the decision "the table is an ARIA grid only where a column edits").
 *
 * @category predicates
 */
export const marksAnEdit = (columns: ReadonlyArray<{ readonly access: ColumnAccess }>): boolean =>
  A.some(columns, (column) => ColumnAccess.is.Edits(column.access))

const decode = S.decodeUnknownResult(TableDefinition, { errors: "all", onExcessProperty: "error" })

/**
 * Reads a definition from unknown input, refusing every decoding issue and every excess key before the row check.
 *
 * @category converting
 */
export const decodeDefinition: {
  /**
   * Data-last: the row and the kit first, for reading each input.
   *
   * **Example** (Input that is not a definition is refused)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { decodeDefinition } from "@inventory/data-table/Definition.rules"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * Result.map(metadata, (found) => Result.isFailure(decodeDefinition(found, floorKit)("not a definition"))) // => Result.succeed(true)
   * ```
   */
  (row: RowFacts, kit: Kit): (input: unknown) => CheckResult
  /**
   * Data-first: the input, the row and the kit.
   *
   * **Example** (Read a definition written as data)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import { decodeDefinition } from "@inventory/data-table/Definition.rules"
   * import { floorKit } from "@inventory/data-table/FloorKit.data"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * const input = { objectType: "Row", columns: [{ property: "sku", access: "Reads" }] }
   * Result.map(metadata, (found) => Result.isSuccess(decodeDefinition(input, found, floorKit))) // => Result.succeed(true)
   * ```
   */
  (input: unknown, row: RowFacts, kit: Kit): CheckResult
} = dual(3, (input: unknown, row: RowFacts, kit: Kit): CheckResult =>
  Result.match(decode(input), {
    onFailure: (error) => Result.fail(A.of(problem.NotADefinition.make({ issue: error.message }))),
    onSuccess: checkDefinition(row, kit)
  })
)

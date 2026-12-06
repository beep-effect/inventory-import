/**
 * The kit: the floor, one entry for each data type, and above it the value types' own entries. A kit draws a value
 * into a React element and says what a column offers; it renders nothing itself.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import * as React from "react"

import type * as Formatters from "@beep/locale/Formatters"
import type { GroupingOf, MetricOf } from "@beep/table-schema/AggregationPolicy"
import { allowedGroupings, allowedMetrics } from "@beep/table-schema/AggregationPolicy"
import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import type { ValueTypeApiName } from "@beep/table-schema/Identifier"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { FilterInputOf, Offers } from "@beep/table-schema/Offers"
import { filterInputsFor } from "@beep/table-schema/Offers"
import type { Presence, PropertyType } from "@beep/table-schema/Property"
import { isValueOf } from "@beep/table-schema/PropertyBehavior"
import { CellName } from "@beep/table-schema/TableDefinition"
import type { UntypedField } from "@beep/table-schema/UntypedField.schema"
import type { DecodedValue } from "@beep/table-schema/ValueBehavior"
import { isValue } from "@beep/table-schema/ValueBehavior"
import type { ValueFormat } from "@beep/table-schema/ValueFormat"
import type { FormatRefusedReason } from "@beep/table-schema/ValueFormatBehavior"

import type { HeldField } from "./Classify.rules.ts"
import { classify, classifyStructFields } from "./Classify.rules.ts"
import type { PropertyDescription } from "./Metadata.rules.ts"
import type { NamedCell } from "./NamedCell.rules.ts"
import type { OneDataType, ValueType } from "./ValueType.rules.ts"
import { ValueTypes } from "./ValueType.rules.ts"
import { CellProblem } from "./values/CellProblem.value.ts"
import { ValueTypeProblem } from "./values/ValueTypeProblem.value.ts"

/**
 * A cell: a function component of its props.
 *
 * @category models
 */
export type Component<Props> = (props: Props) => React.ReactNode

/**
 * What a cell receives: its value, present and typed, and the property it belongs to.
 *
 * @category models
 */
export interface CellProps<A> {
  readonly value: A
  readonly property: PropertyDescription
  /** The reader's formatters: a cell writes its numbers, money and dates through them, in the reader's language. */
  readonly formatters: Formatters.Formatters
}

/**
 * One kit entry, for values of type `A` on data type `T`. Each offer is bounded by `T`'s policy row.
 *
 * @category models
 */
export interface Entry<A, T extends PropertyTypeKind> {
  readonly cell: Component<CellProps<A>>
  /**
   * A value type's cell for a total of its data type that its own guard refuses (an average of costs past a cost's
   * four decimals), so a total still reads as its column's values do. None: the floor of the data type draws it. The
   * floor's own entries never use it.
   */
  readonly total?: Component<CellProps<DecodedValue[T]>> | undefined
  readonly filters: ReadonlyArray<FilterInputOf<T>>
  readonly metrics: ReadonlyArray<MetricOf<T>>
  readonly groupings: ReadonlyArray<GroupingOf<T>>
  /**
   * The words a value reads in, where its cell says it in words (a yes or no reads "Yes" or "No"): the facet lists,
   * the filter menu and the chips say a value as its cell does. A screen's override gives its own.
   */
  readonly words?: (value: A) => string
  /**
   * The format rule the cell writes every value as, where one does ("$26.99" is Currency in US dollars with every
   * digit): a column's Default then reads as that rule does, so the Format menu does not list it beside Default.
   */
  readonly writes?: ValueFormat | undefined
}

/**
 * The floor: one entry for each data type, each typed by the value that type decodes to. A missing type is a compile
 * error.
 *
 * @category models
 */
export type DataTypeEntries = { readonly [T in PropertyTypeKind]: Entry<DecodedValue[T], T> }

export type Drawn = Data.TaggedEnum<{
  readonly Blank: {}
  readonly Missing: {}
  readonly Shown: { readonly element: React.ReactElement }
  readonly Mismatch: { readonly expected: string }
  readonly Refused: { readonly reason: FormatRefusedReason; readonly text: string }
}>

/**
 * What drawing one cell gives: nothing to show (an absent value the property allows), a required value that is
 * missing, the element, a value its guard refused (shown, never hidden), or a value the column's format could not
 * print (said with why and the value as written, never hidden either).
 *
 * **Details**
 *
 * The value holds each case's constructor and the matchers.
 *
 * @category constructors
 */
export const Drawn = Data.taggedEnum<Drawn>()

// A cell is drawn as an element, never called as a function, so a cell may use hooks.
const element: {
  <A>(
    value: A,
    property: PropertyDescription,
    formatters: Formatters.Formatters
  ): (cell: Component<CellProps<A>>) => React.ReactElement
  <A>(
    cell: Component<CellProps<A>>,
    value: A,
    property: PropertyDescription,
    formatters: Formatters.Formatters
  ): React.ReactElement
} = dual(
  4,
  <A>(
    cell: Component<CellProps<A>>,
    value: A,
    property: PropertyDescription,
    formatters: Formatters.Formatters
  ): React.ReactElement => React.createElement(cell, { value, property, formatters })
)

// Draws a value through the floor. Generic in `T`, so `entries[tag]` and `isValue[tag]` belong to the same data type
// (the correlated-union pattern): the guard narrows the value to `DecodedValue[T]`, and the entry takes it. No cast.
// The tag's guard is shallow for a list or a group of fields, so the property's own type holds every element and
// field too: a list of the wrong elements is a Mismatch, never a count.
const drawByDataType: {
  <T extends PropertyTypeKind>(
    tag: T,
    value: unknown,
    property: PropertyDescription,
    formatters: Formatters.Formatters
  ): (entries: DataTypeEntries) => Drawn
  <T extends PropertyTypeKind>(
    entries: DataTypeEntries,
    tag: T,
    value: unknown,
    property: PropertyDescription,
    formatters: Formatters.Formatters
  ): Drawn
} = dual(
  5,
  <T extends PropertyTypeKind>(
    entries: DataTypeEntries,
    tag: T,
    value: unknown,
    property: PropertyDescription,
    formatters: Formatters.Formatters
  ): Drawn => {
    const entry: Entry<DecodedValue[T], T> = entries[tag]
    const guard: P.Refinement<unknown, DecodedValue[T]> = isValue[tag]
    return guard(value) && isValueOf(property.definition.dataType)(value)
      ? Drawn.Shown({ element: element(entry.cell, value, property, formatters) })
      : Drawn.Mismatch({ expected: tag })
  }
)

// A total through a value type's total cell, when it has one: held to its data type's guard, as the floor holds a value.
const totalOf: {
  <T extends PropertyTypeKind>(
    tag: T,
    value: unknown,
    property: PropertyDescription,
    mismatch: () => Drawn,
    formatters: Formatters.Formatters
  ): (cell: Component<CellProps<DecodedValue[T]>> | undefined) => Drawn
  <T extends PropertyTypeKind>(
    cell: Component<CellProps<DecodedValue[T]>> | undefined,
    tag: T,
    value: unknown,
    property: PropertyDescription,
    mismatch: () => Drawn,
    formatters: Formatters.Formatters
  ): Drawn
} = dual(
  6,
  <T extends PropertyTypeKind>(
    cell: Component<CellProps<DecodedValue[T]>> | undefined,
    tag: T,
    value: unknown,
    property: PropertyDescription,
    mismatch: () => Drawn,
    formatters: Formatters.Formatters
  ): Drawn => {
    const guard: P.Refinement<unknown, DecodedValue[T]> = isValue[tag]
    return O.match(O.fromUndefinedOr(cell), {
      onNone: mismatch,
      onSome: (found) =>
        guard(value) && isValueOf(property.definition.dataType)(value)
          ? Drawn.Shown({ element: element(found, value, property, formatters) })
          : mismatch()
    })
  }
)

// A draw that does not match, named by what the column expected: the type's own name where it has one, else its data
// type's.
const mismatchOf: {
  (dataType: string): (identity: O.Option<string>) => () => Drawn
  (identity: O.Option<string>, dataType: string): () => Drawn
} = dual(
  2,
  (identity: O.Option<string>, dataType: string): (() => Drawn) =>
    (): Drawn =>
      O.match(identity, {
        onNone: () => Drawn.Mismatch({ expected: dataType }),
        onSome: (expected) => Drawn.Mismatch({ expected })
      })
)

// The floor's words for a value of a data type, when its entry says it in words; generic, as `drawByDataType`.
const floorSentence: {
  <T extends PropertyTypeKind>(tag: T): (entries: DataTypeEntries) => O.Option<(value: unknown) => O.Option<string>>
  <T extends PropertyTypeKind>(entries: DataTypeEntries, tag: T): O.Option<(value: unknown) => O.Option<string>>
} = dual(
  2,
  <T extends PropertyTypeKind>(entries: DataTypeEntries, tag: T): O.Option<(value: unknown) => O.Option<string>> => {
    const entry: Entry<DecodedValue[T], T> = entries[tag]
    const guard: P.Refinement<unknown, DecodedValue[T]> = isValue[tag]
    return O.map(
      O.fromUndefinedOr(entry.words),
      (say) =>
        (value: unknown): O.Option<string> =>
          guard(value) ? O.some(say(value)) : O.none()
    )
  }
)

// The floor's offers for a data type; generic, so `entries[tag]` is that type's entry.
const floorOffers: {
  <T extends PropertyTypeKind>(tag: T): (entries: DataTypeEntries) => Offers
  <T extends PropertyTypeKind>(entries: DataTypeEntries, tag: T): Offers
} = dual(2, <T extends PropertyTypeKind>(entries: DataTypeEntries, tag: T): Offers => {
  const entry: Entry<DecodedValue[T], T> = entries[tag]
  return { filters: entry.filters, metrics: entry.metrics, groupings: entry.groupings }
})

// An entry's offers held to its data type's policy row at run time: what the row allows is kept, the rest dropped.
const withinPolicy: {
  (offers: Offers): (dataType: PropertyTypeKind) => { readonly kept: Offers; readonly dropped: ReadonlyArray<string> }
  (dataType: PropertyTypeKind, offers: Offers): { readonly kept: Offers; readonly dropped: ReadonlyArray<string> }
} = dual(
  2,
  (dataType: PropertyTypeKind, offers: Offers): { readonly kept: Offers; readonly dropped: ReadonlyArray<string> } => {
    const filters: ReadonlyArray<string> = filterInputsFor(dataType)
    const metrics: ReadonlyArray<string> = allowedMetrics[dataType]
    const groupings: ReadonlyArray<string> = allowedGroupings[dataType]
    return {
      kept: {
        filters: A.filter(offers.filters, (offer) => A.contains(filters, offer)),
        metrics: A.filter(offers.metrics, (offer) => A.contains(metrics, offer)),
        groupings: A.filter(offers.groupings, (offer) => A.contains(groupings, offer))
      },
      dropped: [
        ...A.filter(offers.filters, (offer) => !A.contains(filters, offer)),
        ...A.filter(offers.metrics, (offer) => !A.contains(metrics, offer)),
        ...A.filter(offers.groupings, (offer) => !A.contains(groupings, offer))
      ]
    }
  }
)

class ValueEntry {
  readonly #valueEntry = "ValueEntry"
  readonly type: ValueType<unknown, PropertyTypeKind>
  readonly draw: {
    (
      property: PropertyDescription,
      floor: DataTypeEntries,
      formatters: Formatters.Formatters
    ): (value: unknown) => Drawn
    (value: unknown, property: PropertyDescription, floor: DataTypeEntries, formatters: Formatters.Formatters): Drawn
  }
  /** Draws a total its value type refuses through the entry's total cell; `Mismatch` when it has none. */
  readonly drawTotal: {
    (property: PropertyDescription, formatters: Formatters.Formatters): (value: unknown) => Drawn
    (value: unknown, property: PropertyDescription, formatters: Formatters.Formatters): Drawn
  }
  /** `None` when the entry only makes the value type known: the floor of its data type draws and offers. */
  readonly offers: O.Option<Offers>
  /** The offers its data type's policy row forbids, dropped from `offers`. */
  readonly problems: ReadonlyArray<ValueTypeProblem>
  /** The format rule its cell writes every value as; `None` when it says none, or when the floor draws it. */
  readonly writes: O.Option<ValueFormat>
  /**
   * The words its owner says a value in (a category's "raw-materials"), held behind the schema's guard: `None` for a
   * value the value type does not admit. `None` when the entry says none, or when the floor draws it.
   */
  readonly words: O.Option<(value: unknown) => O.Option<string>>
  constructor(
    type: ValueType<unknown, PropertyTypeKind>,
    draw: {
      (
        property: PropertyDescription,
        floor: DataTypeEntries,
        formatters: Formatters.Formatters
      ): (value: unknown) => Drawn
      (value: unknown, property: PropertyDescription, floor: DataTypeEntries, formatters: Formatters.Formatters): Drawn
    },
    drawTotal: {
      (property: PropertyDescription, formatters: Formatters.Formatters): (value: unknown) => Drawn
      (value: unknown, property: PropertyDescription, formatters: Formatters.Formatters): Drawn
    },
    offers: O.Option<Offers>,
    problems: ReadonlyArray<ValueTypeProblem>,
    writes: O.Option<ValueFormat>,
    words: O.Option<(value: unknown) => O.Option<string>>
  ) {
    this.type = type
    this.draw = draw
    this.drawTotal = drawTotal
    this.offers = offers
    this.problems = problems
    this.writes = writes
    this.words = words
  }

  /** Whether a value is a `ValueEntry` made by {@link Kit.valueType}. */
  static readonly is = (input: unknown): input is ValueEntry => P.isReadonlyObject(input) && #valueEntry in input
}

/**
 * A value type's entry, its value's type closed behind its schema's guard, so a kit holds many in one map with no
 * cast. Made only by {@link Kit.valueType}: its offers were checked against its own data type there.
 * /
 *
 * @category models
 */
export type { ValueEntry }

/**
 * One field of the row a named cell reads beside its value: its name and the property type its schema was classified
 * as, which a definition's check compares with the row's own.
 *
 * @category models
 */
export interface CellRead {
  readonly field: PropertyApiName
  readonly type: PropertyType
  readonly presence: Presence
  readonly held: HeldField
}

class CellEntry {
  readonly #cellEntry = "CellEntry"
  readonly name: CellName
  /** The property type the cell's value schema was classified as: a column of another type cannot name it. */
  readonly type: PropertyType
  /** The value type its schema names, when the kit knows one. */
  readonly valueType: O.Option<ValueTypeApiName>
  /** The other fields of the row it reads, in the order they were declared. */
  readonly reads: ReadonlyArray<CellRead>
  /**
   * Draws a present value: `Shown` only when the column's property type and the cell's own schema both admit it (and
   * the row holds every field it reads), otherwise a `Mismatch`.
   */
  readonly draw: {
    (property: PropertyDescription, row: unknown, formatters: Formatters.Formatters): (value: unknown) => Drawn
    (value: unknown, property: PropertyDescription, row: unknown, formatters: Formatters.Formatters): Drawn
  }
  /** Its words for a value, when it says one in words; `None` for a value its schema does not admit. */
  readonly words: O.Option<(value: unknown) => O.Option<string>>
  constructor(
    name: CellName,
    type: PropertyType,
    valueType: O.Option<ValueTypeApiName>,
    reads: ReadonlyArray<CellRead>,
    draw: {
      (property: PropertyDescription, row: unknown, formatters: Formatters.Formatters): (value: unknown) => Drawn
      (value: unknown, property: PropertyDescription, row: unknown, formatters: Formatters.Formatters): Drawn
    },
    words: O.Option<(value: unknown) => O.Option<string>>
  ) {
    this.name = name
    this.type = type
    this.valueType = valueType
    this.reads = reads
    this.draw = draw
    this.words = words
  }

  /** Whether a value is a `CellEntry` made by {@link Kit.withCells}. */
  static readonly is = (input: unknown): input is CellEntry => P.isReadonlyObject(input) && #cellEntry in input
}

/**
 * A named cell as the kit holds it, its value's type closed behind the registration's guard, as a value type's entry
 * is. Made only by {@link Kit.withCells}: its schema, and each field it reads, were classified against the kit's own
 * value types there.
 * /
 *
 * @category models
 */
export type { CellEntry }

/**
 * What a kit could not take: a value type its table refused, an entry's offers outside its policy, or a cell.
 *
 * @category models
 */
export type KitProblem = ValueTypeProblem | CellProblem

/**
 * The shape of a kit's names: each registered cell's name, and the value it draws. Type only.
 *
 * @category models
 */
export type CellsShape = { readonly [name: string]: unknown }

/**
 * Cells given to a kit under their names.
 *
 * @category models
 */
export type NamedCells = { readonly [name: string]: NamedCell<unknown> }

/**
 * The value each named cell draws, by name.
 *
 * @category models
 */
export type NamedCellValues<Added extends NamedCells> = {
  readonly [N in keyof Added]: Added[N] extends NamedCell<infer A> ? A : never
}

/**
 * The names of a kit's cells that may draw a column whose present value is `V`: a name is offered only where every
 * value the column holds is one its cell draws. `CommaList` (a list of texts) is not offered for a list of vendors,
 * nor `Code` (a text) for a number.
 *
 * @category models
 */
export type CellFor<Cells, V> = {
  readonly [N in Extract<keyof Cells, string>]: [V] extends [Cells[N]] ? N : never
}[Extract<keyof Cells, string>]

// One value type's entry, as `Kit.valueType` makes it.
const valueEntryOf: {
  <A, T extends PropertyTypeKind>(type: ValueType<A, T>): ValueEntry
  <A, T extends PropertyTypeKind>(
    type: ValueType<A, T> & OneDataType<NoInfer<T>>,
    entry: Entry<NoInfer<A>, NoInfer<T>>
  ): ValueEntry
} = <A, T extends PropertyTypeKind>(type: ValueType<A, T>, entry?: Entry<A, T>): ValueEntry => {
  // Built once for the entry, never on a draw.
  const is = S.is(type.schema)
  const mismatch = mismatchOf(type.identity, type.dataType)
  return O.match(O.fromUndefinedOr(entry), {
    onNone: () =>
      new ValueEntry(
        type,
        dual(
          4,
          (
            value: unknown,
            property: PropertyDescription,
            floor: DataTypeEntries,
            formatters: Formatters.Formatters
          ): Drawn => (is(value) ? drawByDataType(floor, type.dataType, value, property, formatters) : mismatch())
        ),
        dual(3, (_value: unknown, _property: PropertyDescription, _formatters: Formatters.Formatters): Drawn =>
          mismatch()
        ),
        O.none(),
        [],
        O.none(),
        O.none()
      ),
    onSome: (entry) => entryOf(type, entry, is, mismatch)
  })
}

// One value type's entry where `Kit.valueType` is given how to draw it.
const entryOf: {
  <A, T extends PropertyTypeKind>(
    entry: Entry<A, T>,
    is: (value: unknown) => value is A,
    mismatch: () => Drawn
  ): (type: ValueType<A, T>) => ValueEntry
  <A, T extends PropertyTypeKind>(
    type: ValueType<A, T>,
    entry: Entry<A, T>,
    is: (value: unknown) => value is A,
    mismatch: () => Drawn
  ): ValueEntry
} = dual(
  4,
  <A, T extends PropertyTypeKind>(
    type: ValueType<A, T>,
    entry: Entry<A, T>,
    is: (value: unknown) => value is A,
    mismatch: () => Drawn
  ): ValueEntry => {
    const policy = withinPolicy(type.dataType, entry)
    return new ValueEntry(
      type,
      dual(
        4,
        (
          value: unknown,
          property: PropertyDescription,
          _floor: DataTypeEntries,
          formatters: Formatters.Formatters
        ): Drawn =>
          is(value) && isValueOf(property.definition.dataType)(value)
            ? Drawn.Shown({ element: element(entry.cell, value, property, formatters) })
            : mismatch()
      ),
      dual(3, (value: unknown, property: PropertyDescription, formatters: Formatters.Formatters): Drawn =>
        totalOf(entry.total, type.dataType, value, property, mismatch, formatters)
      ),
      O.some(policy.kept),
      A.map(A.match(policy.dropped, { onEmpty: () => [], onNonEmpty: (offers) => [offers] }), (offers) =>
        ValueTypeProblem.cases.OffersOutsidePolicy.make({ identity: type.identity, dataType: type.dataType, offers })
      ),
      O.fromUndefinedOr(entry.writes),
      O.map(
        O.fromUndefinedOr(entry.words),
        (say) =>
          (value: unknown): O.Option<string> =>
            is(value) ? O.some(say(value)) : O.none()
      )
    )
  }
)

// One named cell's registration: its schema and each field it reads classified against the kit's value types, or every
// field the adapter refused, each path starting at the cell's name. The cell's draw is held to its column's property
// type, then to its own schema, before it is called.
const register: {
  (
    name: CellName,
    cell: NamedCell<unknown>
  ): (valueTypes: ValueTypes) => Result.Result<CellEntry, A.NonEmptyReadonlyArray<UntypedField>>
  (
    valueTypes: ValueTypes,
    name: CellName,
    cell: NamedCell<unknown>
  ): Result.Result<CellEntry, A.NonEmptyReadonlyArray<UntypedField>>
} = dual(
  3,
  (
    valueTypes: ValueTypes,
    name: CellName,
    cell: NamedCell<unknown>
  ): Result.Result<CellEntry, A.NonEmptyReadonlyArray<UntypedField>> => {
    const value = classify(cell.schema.ast, valueTypes, [name])
    const reads = classifyStructFields(cell.reads, valueTypes, [name])
    const refused = A.flatten(A.getFailures([value, reads]))
    const identifier = O.fromNullishOr(SchemaAST.resolveIdentifier(SchemaAST.toType(cell.schema.ast)))
    return A.match(refused, {
      onNonEmpty: (fields) => Result.fail(fields),
      onEmpty: () =>
        Result.map(Result.all({ value, reads }), ({ value: classified, reads }) => {
          const mismatch = mismatchOf(identifier, classified.dataType.type)
          return new CellEntry(
            name,
            classified.dataType,
            classified.valueType,
            A.map(reads, ({ apiName, dataType, presence }) => ({
              field: PropertyApiName.make(apiName),
              type: dataType,
              presence,
              held: O.match(
                A.findFirst(cell.reads.propertySignatures, (signature) => signature.name === apiName),
                {
                  onNone: (): HeldField => "Unknown",
                  onSome: ({ type }) => type
                }
              )
            })),
            dual(
              4,
              (drawn: unknown, property: PropertyDescription, row: unknown, formatters: Formatters.Formatters): Drawn =>
                isValueOf(property.definition.dataType)(drawn)
                  ? O.match(cell.element(drawn, property, row, formatters), {
                      onNone: mismatch,
                      onSome: (element) => Drawn.Shown({ element })
                    })
                  : mismatch()
            ),
            cell.words
          )
        })
    })
  }
)

const decodeCellName = S.decodeOption(CellName)

/**
 * A kit: the floor, the value types' entries by identity, the table of value types the adapter reads, and the cells
 * registered under names. A plain value, composed and passed in; nothing is registered globally. The adapter is
 * called with `kit.valueTypes`, so the adapter and the kit can never disagree on which value types exist.
 *
 * **Details**
 *
 * `Cells` is the compile time's view of the named cells: each name and the value its cell draws. It is a type only
 * (`"~cells"`, never set), covariant, so a kit with cells is still a `Kit`. The run time holds the same cells as
 * erased entries in `cells`.
 *
 * @category models
 */
export class Kit<Cells extends CellsShape = {}> {
  readonly #kit = "Kit"
  readonly byDataType: DataTypeEntries
  readonly byValueType: HashMap.HashMap<ValueTypeApiName, ValueEntry>
  readonly valueTypes: ValueTypes
  /** The named cells, each closed behind its registration's guard. */
  readonly cells: HashMap.HashMap<CellName, CellEntry>
  /** The compile time's names: each registered name and the value its cell draws. Never set: a type only. */
  declare readonly "~cells": Cells
  readonly #entryProblems: ReadonlyArray<KitProblem>
  private constructor(
    byDataType: DataTypeEntries,
    byValueType: HashMap.HashMap<ValueTypeApiName, ValueEntry>,
    valueTypes: ValueTypes,
    cells: HashMap.HashMap<CellName, CellEntry>,
    entryProblems: ReadonlyArray<KitProblem>
  ) {
    this.byDataType = byDataType
    this.byValueType = byValueType
    this.valueTypes = valueTypes
    this.cells = cells
    this.#entryProblems = entryProblems
  }

  /**
   * What the kit's table of value types did not take, the offers its entries had dropped, and the cells it did not
   * register. Every kit is tested to have none.
   */
  get problems(): ReadonlyArray<KitProblem> {
    return A.appendAll(this.valueTypes.problems, this.#entryProblems)
  }

  /** Draws a present value through the floor of its data type: its guard, then its cell, or a `Mismatch`. */
  readonly drawByDataType: {
    (value: unknown, property: PropertyDescription, formatters: Formatters.Formatters): (tag: PropertyTypeKind) => Drawn
    (tag: PropertyTypeKind, value: unknown, property: PropertyDescription, formatters: Formatters.Formatters): Drawn
  } = dual(
    4,
    (tag: PropertyTypeKind, value: unknown, property: PropertyDescription, formatters: Formatters.Formatters): Drawn =>
      drawByDataType(this.byDataType, tag, value, property, formatters)
  )

  /** The words the floor of a data type says a value in, when it says one in words. */
  wordsByDataType(tag: PropertyTypeKind): O.Option<(value: unknown) => O.Option<string>> {
    return floorSentence(this.byDataType, tag)
  }

  /** The format rule the floor of a data type writes every value as, when it says one. */
  writesByDataType(tag: PropertyTypeKind): O.Option<ValueFormat> {
    return O.fromUndefinedOr(this.byDataType[tag].writes)
  }

  /** What the floor of a data type offers. */
  offersByDataType(tag: PropertyTypeKind): Offers {
    return floorOffers(this.byDataType, tag)
  }

  /** Whether a value is a `Kit` made here. */
  static readonly is = (input: unknown): input is Kit => P.isReadonlyObject(input) && #kit in input

  /** The floor. A missing data type, a cell of the wrong value, or an offer outside the policy is a compile error. */
  static readonly byDataType = (entries: DataTypeEntries): Kit =>
    new Kit(entries, HashMap.empty(), ValueTypes.empty, HashMap.empty(), [])

  /**
   * One value type's entry. Its cell receives the schema's decoded type, and its offers are bounded by the value
   * type's own data type. Without an entry, the value type is only made known (the adapter can type its fields), and
   * the floor of its data type draws it, still through the schema's guard.
   *
   * **Gotchas**
   *
   * The compiler bounds the offers by `T`, and refuses a union `T` (a value type upcast to a wider data type). The
   * run time holds them to the policy row of the value type's own data type as well: an offer outside it is dropped
   * and listed in the kit's problems as `OffersOutsidePolicy`.
   */
  static readonly valueType: {
    <A, T extends PropertyTypeKind>(type: ValueType<A, T>): ValueEntry
    <A, T extends PropertyTypeKind>(
      type: ValueType<A, T> & OneDataType<NoInfer<T>>,
      entry: Entry<NoInfer<A>, NoInfer<T>>
    ): ValueEntry
  } = valueEntryOf

  // This rests on `ValueTypes.add`, whose rule
  // the decision "a value types identity is checked at run time" settles: each
  // entry goes through the kit's own ValueTypes.add, so the first of an identity wins for the adapter and the kit
  // alike; a later one, or one with no identity, is a problem and changes nothing.
  /** Refines a kit with value types' entries, in order. Returns a new kit, its named cells kept. */
  static readonly byValueType: {
    /**
     * Data-last: the entries first, for a pipe from the kit.
     *
     * **Example** (A named value type is made known)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as HashMap from "effect/HashMap"
     * import * as S from "effect/Schema"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { Kit } from "@inventory/data-table/Kit.rules"
     * import { ValueType } from "@inventory/data-table/ValueType.rules"
     *
     * const Sku = ValueType.of(S.String.annotate({ identifier: "Sku" }), { dataType: "String" })
     * HashMap.size(pipe(floorKit, Kit.byValueType([Kit.valueType(Sku)])).byValueType) // => 1
     * ```
     */
    (entries: ReadonlyArray<ValueEntry>): <Cells extends CellsShape>(kit: Kit<Cells>) => Kit<Cells>
    /**
     * Data-first: the kit and the entries.
     *
     * **Example** (A value type with no identity is listed as a problem)
     *
     * ```ts
     * import * as S from "effect/Schema"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import { Kit } from "@inventory/data-table/Kit.rules"
     * import { ValueType } from "@inventory/data-table/ValueType.rules"
     *
     * const plain = ValueType.of(S.String, { dataType: "String" })
     * Kit.byValueType(floorKit, [Kit.valueType(plain)]).problems.length // => 1
     * ```
     */
    <Cells extends CellsShape>(kit: Kit<Cells>, entries: ReadonlyArray<ValueEntry>): Kit<Cells>
  } = dual(2, <Cells extends CellsShape>(kit: Kit<Cells>, entries: ReadonlyArray<ValueEntry>): Kit<Cells> =>
    A.reduce(entries, kit, (acc, entry) => {
      const added = ValueTypes.add(acc.valueTypes, entry.type)
      const byValueType = O.match(entry.type.identity, {
        onNone: () => acc.byValueType,
        onSome: (identity) => (added.taken ? HashMap.set(acc.byValueType, identity, entry) : acc.byValueType)
      })
      return new Kit<Cells>(
        acc.byDataType,
        byValueType,
        added.valueTypes,
        acc.cells,
        added.taken ? A.appendAll(acc.#entryProblems, entry.problems) : acc.#entryProblems
      )
    })
  )

  /**
   * Registers cells under their names, in order. Returns a new kit whose names say, at compile time, the value each
   * cell draws.
   *
   * **Details**
   *
   * Each cell's schema, and each field it reads, is classified against the kit's own value types, so register cells
   * after the value types they name. A schema the adapter cannot type is not registered (`CellShapeRefused`); a name
   * already taken keeps its first cell (`CellNamedTwice`); a name that is not PascalCase is not registered
   * (`NotACellName`). Each is listed in the kit's problems.
   */
  static readonly withCells: {
    /**
     * Data-last: the named cells first, for a pipe from the kit.
     *
     * **Example** (Register a cell under its name)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as HashMap from "effect/HashMap"
     * import * as S from "effect/Schema"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import type { CellProps } from "@inventory/data-table/Kit.rules"
     * import { Kit } from "@inventory/data-table/Kit.rules"
     * import { NamedCell } from "@inventory/data-table/NamedCell.rules"
     *
     * const AsCode = (props: CellProps<string>) => `code ${props.value}`
     * HashMap.size(pipe(floorKit, Kit.withCells({ Code: NamedCell.of(S.String, AsCode) })).cells) // => 1
     * ```
     */
    <const Added extends NamedCells>(
      added: Added
    ): <Cells extends CellsShape>(kit: Kit<Cells>) => Kit<Cells & NamedCellValues<Added>>
    /**
     * Data-first: the kit and the named cells.
     *
     * **Example** (A name that is not PascalCase is not registered)
     *
     * ```ts
     * import * as HashMap from "effect/HashMap"
     * import * as S from "effect/Schema"
     * import { floorKit } from "@inventory/data-table/FloorKit.data"
     * import type { CellProps } from "@inventory/data-table/Kit.rules"
     * import { Kit } from "@inventory/data-table/Kit.rules"
     * import { NamedCell } from "@inventory/data-table/NamedCell.rules"
     *
     * const AsCode = (props: CellProps<string>) => `code ${props.value}`
     * HashMap.size(Kit.withCells(floorKit, { code: NamedCell.of(S.String, AsCode) }).cells) // => 0
     * ```
     */
    <Cells extends CellsShape, const Added extends NamedCells>(
      kit: Kit<Cells>,
      added: Added
    ): Kit<Cells & NamedCellValues<Added>>
  } = dual(
    2,
    <Cells extends CellsShape, Added extends NamedCells>(
      kit: Kit<Cells>,
      added: Added
    ): Kit<Cells & NamedCellValues<Added>> => {
      const given: NamedCells = added
      const registered = A.reduce(
        R.toEntries(given),
        { cells: kit.cells, problems: kit.#entryProblems },
        (acc, [given, cell]) =>
          O.match(decodeCellName(given), {
            onNone: () => ({
              cells: acc.cells,
              problems: A.append(acc.problems, CellProblem.cases.NotACellName.make({ name: given }))
            }),
            onSome: (name) =>
              HashMap.has(acc.cells, name)
                ? {
                    cells: acc.cells,
                    problems: A.append(acc.problems, CellProblem.cases.CellNamedTwice.make({ cell: name }))
                  }
                : Result.match(register(kit.valueTypes, name, cell), {
                    onFailure: (fields) => ({
                      cells: acc.cells,
                      problems: A.append(acc.problems, CellProblem.cases.CellShapeRefused.make({ cell: name, fields }))
                    }),
                    onSuccess: (entry) => ({ cells: HashMap.set(acc.cells, name, entry), problems: acc.problems })
                  })
          })
      )
      return new Kit<Cells & NamedCellValues<Added>>(
        kit.byDataType,
        kit.byValueType,
        kit.valueTypes,
        registered.cells,
        registered.problems
      )
    }
  )
}

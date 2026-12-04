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
import * as S from "effect/Schema"

import * as React from "react"

import type { GroupingOf, MetricOf } from "../core/Aggregation/Aggregation.policy.ts"
import { allowedGroupings, allowedMetrics } from "../core/Aggregation/Aggregation.policy.ts"
import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import type { ValueTypeApiName } from "../core/Identifier/Identifier.model.ts"
import { isValueOf } from "../core/Property/Property.behavior.ts"
import type { DecodedValue } from "../core/Value/Value.behavior.ts"
import { isValue } from "../core/Value/Value.behavior.ts"
import type { FormatRefusedReason } from "../core/ValueFormat/ValueFormat.behavior.ts"
import type { ValueFormat } from "../core/ValueFormat/ValueFormat.model.ts"
import type { PropertyDescription } from "./Metadata.ts"
import type { FilterInputOf, Offers } from "./Offers.ts"
import { filterInputsFor } from "./Offers.ts"
import type { OneDataType, ValueType } from "./ValueType.ts"
import { ValueTypeProblem, ValueTypes } from "./ValueType.ts"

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

/**
 * What drawing one cell gives: nothing to show (an absent value the property allows), a required value that is
 * missing, the element, a value its guard refused (shown, never hidden), or a value the column's format could not
 * print (said with why and the value as written, never hidden either).
 *
 * @category models
 */
export type Drawn = Data.TaggedEnum<{
  Blank: {}
  Missing: {}
  Shown: { readonly element: React.ReactElement }
  Mismatch: { readonly expected: string }
  Refused: { readonly reason: FormatRefusedReason; readonly text: string }
}>

/**
 * Constructors and matchers of {@link Drawn}.
 *
 * @category constructors
 */
export const Drawn = Data.taggedEnum<Drawn>()

// A cell is drawn as an element, never called as a function, so a cell may use hooks.
const element = <A>(cell: Component<CellProps<A>>, value: A, property: PropertyDescription): React.ReactElement =>
  React.createElement(cell, { value, property })

// Draws a value through the floor. Generic in `T`, so `entries[tag]` and `isValue[tag]` belong to the same data type
// (the correlated-union pattern): the guard narrows the value to `DecodedValue[T]`, and the entry takes it. No cast.
// The tag's guard is shallow for a list or a group of fields, so the property's own type holds every element and
// field too: a list of the wrong elements is a Mismatch, never a count.
const drawByDataType = <T extends PropertyTypeKind>(
  entries: DataTypeEntries,
  tag: T,
  value: unknown,
  property: PropertyDescription
): Drawn => {
  const entry: Entry<DecodedValue[T], T> = entries[tag]
  const guard: P.Refinement<unknown, DecodedValue[T]> = isValue[tag]
  return guard(value) && isValueOf(property.definition.dataType)(value)
    ? Drawn.Shown({ element: element(entry.cell, value, property) })
    : Drawn.Mismatch({ expected: tag })
}

// A total through a value type's total cell, when it has one: held to its data type's guard, as the floor holds a value.
const totalOf = <T extends PropertyTypeKind>(
  cell: Component<CellProps<DecodedValue[T]>> | undefined,
  tag: T,
  value: unknown,
  property: PropertyDescription,
  expected: string
): Drawn => {
  const guard: P.Refinement<unknown, DecodedValue[T]> = isValue[tag]
  return cell !== undefined && guard(value) && isValueOf(property.definition.dataType)(value)
    ? Drawn.Shown({ element: element(cell, value, property) })
    : Drawn.Mismatch({ expected })
}

// The floor's words for a value of a data type, when its entry says it in words; generic, as `drawByDataType`.
const floorWords = <T extends PropertyTypeKind>(
  entries: DataTypeEntries,
  tag: T
): O.Option<(value: unknown) => O.Option<string>> => {
  const entry: Entry<DecodedValue[T], T> = entries[tag]
  const guard: P.Refinement<unknown, DecodedValue[T]> = isValue[tag]
  return O.map(
    O.fromUndefinedOr(entry.words),
    (say) =>
      (value: unknown): O.Option<string> =>
        guard(value) ? O.some(say(value)) : O.none()
  )
}

// The floor's offers for a data type; generic, so `entries[tag]` is that type's entry.
const floorOffers = <T extends PropertyTypeKind>(entries: DataTypeEntries, tag: T): Offers => {
  const entry: Entry<DecodedValue[T], T> = entries[tag]
  return { filters: entry.filters, metrics: entry.metrics, groupings: entry.groupings }
}

// An entry's offers held to its data type's policy row at run time: what the row allows is kept, the rest dropped.
const withinPolicy = (
  dataType: PropertyTypeKind,
  offers: Offers
): { readonly kept: Offers; readonly dropped: ReadonlyArray<string> } => {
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

/**
 * A value type's entry, its value's type closed behind its schema's guard, so a kit holds many in one map with no
 * cast. Made only by {@link Kit.valueType}: its offers were checked against its own data type there.
 */
class ValueEntry {
  readonly #valueEntry = "ValueEntry"
  readonly type: ValueType<unknown, PropertyTypeKind>
  readonly draw: (value: unknown, property: PropertyDescription, floor: DataTypeEntries) => Drawn
  /** Draws a total its value type refuses through the entry's total cell; `Mismatch` when it has none. */
  readonly drawTotal: (value: unknown, property: PropertyDescription) => Drawn
  /** `None` when the entry only makes the value type known: the floor of its data type draws and offers. */
  readonly offers: O.Option<Offers>
  /** The offers its data type's policy row forbids, dropped from `offers`. */
  readonly problems: ReadonlyArray<ValueTypeProblem>
  /** The format rule its cell writes every value as; `None` when it says none, or when the floor draws it. */
  readonly writes: O.Option<ValueFormat>
  constructor(
    type: ValueType<unknown, PropertyTypeKind>,
    draw: (value: unknown, property: PropertyDescription, floor: DataTypeEntries) => Drawn,
    drawTotal: (value: unknown, property: PropertyDescription) => Drawn,
    offers: O.Option<Offers>,
    problems: ReadonlyArray<ValueTypeProblem>,
    writes: O.Option<ValueFormat>
  ) {
    this.type = type
    this.draw = draw
    this.drawTotal = drawTotal
    this.offers = offers
    this.problems = problems
    this.writes = writes
  }

  /** Whether a value is a `ValueEntry` made by {@link Kit.valueType}. */
  static readonly is = (input: unknown): input is ValueEntry => P.isReadonlyObject(input) && #valueEntry in input
}

export type { ValueEntry }

/**
 * A kit: the floor, the value types' entries by identity, and the table of value types the adapter reads. A plain
 * value, composed and passed in; nothing is registered globally. The adapter is called with `kit.valueTypes`, so the
 * adapter and the kit can never disagree on which value types exist.
 *
 * @category models
 */
export class Kit {
  readonly #kit = "Kit"
  readonly byDataType: DataTypeEntries
  readonly byValueType: HashMap.HashMap<ValueTypeApiName, ValueEntry>
  readonly valueTypes: ValueTypes
  readonly #entryProblems: ReadonlyArray<ValueTypeProblem>
  private constructor(
    byDataType: DataTypeEntries,
    byValueType: HashMap.HashMap<ValueTypeApiName, ValueEntry>,
    valueTypes: ValueTypes,
    entryProblems: ReadonlyArray<ValueTypeProblem>
  ) {
    this.byDataType = byDataType
    this.byValueType = byValueType
    this.valueTypes = valueTypes
    this.#entryProblems = entryProblems
  }

  /** What the kit's table of value types did not take, and the offers its entries had dropped. Every kit is tested to have none. */
  get problems(): ReadonlyArray<ValueTypeProblem> {
    return A.appendAll(this.valueTypes.problems, this.#entryProblems)
  }

  /** Draws a present value through the floor of its data type: its guard, then its cell, or a `Mismatch`. */
  drawByDataType(tag: PropertyTypeKind, value: unknown, property: PropertyDescription): Drawn {
    return drawByDataType(this.byDataType, tag, value, property)
  }

  /** The words the floor of a data type says a value in, when it says one in words. */
  wordsByDataType(tag: PropertyTypeKind): O.Option<(value: unknown) => O.Option<string>> {
    return floorWords(this.byDataType, tag)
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
    new Kit(entries, HashMap.empty(), ValueTypes.empty, [])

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
  } = <A, T extends PropertyTypeKind>(type: ValueType<A, T>, entry?: Entry<A, T>): ValueEntry => {
    // Built once for the entry, never on a draw.
    const is = S.is(type.schema)
    const expected: string = O.getOrElse(type.identity, () => type.dataType)
    if (entry === undefined) {
      return new ValueEntry(
        type,
        (value, property, floor) =>
          is(value) ? drawByDataType(floor, type.dataType, value, property) : Drawn.Mismatch({ expected }),
        () => Drawn.Mismatch({ expected }),
        O.none(),
        [],
        O.none()
      )
    }
    const policy = withinPolicy(type.dataType, entry)
    return new ValueEntry(
      type,
      (value, property) =>
        is(value) && isValueOf(property.definition.dataType)(value)
          ? Drawn.Shown({ element: element(entry.cell, value, property) })
          : Drawn.Mismatch({ expected }),
      (value, property) => totalOf(entry.total, type.dataType, value, property, expected),
      O.some(policy.kept),
      A.map(A.match(policy.dropped, { onEmpty: () => [], onNonEmpty: (offers) => [offers] }), (offers) =>
        ValueTypeProblem.cases.OffersOutsidePolicy.make({ identity: type.identity, dataType: type.dataType, offers })
      ),
      O.fromUndefinedOr(entry.writes)
    )
  }

  // This rests on `ValueTypes.add` in `table/ValueType.ts`, whose rule
  // explorations/data-table/decisions/2026-12-04-a-value-types-identity-is-checked-at-run-time.md settles: each
  // entry goes through the kit's own ValueTypes.add, so the first of an identity wins for the adapter and the kit
  // alike; a later one, or one with no identity, is a problem and changes nothing.
  /** Refines a kit with value types' entries, in order. Returns a new kit. */
  static readonly byValueType: {
    (entries: ReadonlyArray<ValueEntry>): (kit: Kit) => Kit
    (kit: Kit, entries: ReadonlyArray<ValueEntry>): Kit
  } = dual(
    2,
    (kit: Kit, entries: ReadonlyArray<ValueEntry>): Kit =>
      A.reduce(entries, kit, (acc, entry) => {
        const added = ValueTypes.add(acc.valueTypes, entry.type)
        const byValueType = O.match(entry.type.identity, {
          onNone: () => acc.byValueType,
          onSome: (identity) => (added.taken ? HashMap.set(acc.byValueType, identity, entry) : acc.byValueType)
        })
        return new Kit(
          acc.byDataType,
          byValueType,
          added.valueTypes,
          added.taken ? A.appendAll(acc.#entryProblems, entry.problems) : acc.#entryProblems
        )
      })
  )
}

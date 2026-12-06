/**
 * The port's filter tree over held rows: checked against the port's policy, each operand read as its property's data
 * type, then compiled to one predicate over rows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { LocaleTag } from "@beep/locale/LocaleTag"
import type { ObjectFilter } from "@beep/table-schema/Filter"
import { And, Not, Or, PropertyFilter } from "@beep/table-schema/Filter"
import { foldFilter } from "@beep/table-schema/FilterBehavior"
import { UnknownProperty, checkFilter } from "@beep/table-schema/FilterPolicy"
import type { PropertyType } from "@beep/table-schema/Property"
import { PropertyByName, PropertySelector } from "@beep/table-schema/Property"
import { isValueOf, operandCodec, operandType, selectedType } from "@beep/table-schema/PropertyBehavior"
import type { Refusal } from "@beep/table-schema/QueryRefused"
import { OperandUnreadable } from "@beep/table-schema/QueryRefused"
import type { ScalarValue } from "@beep/table-schema/Value"

import type { Metadata, PropertyReader } from "./Metadata.rules.ts"
import type { Scalar } from "./Order.rules.ts"
import { isBlankFor, sortable } from "./Order.rules.ts"
import { fold } from "./Search.rules.ts"
import { isBlankText } from "./Text.rules.ts"

/**
 * A compiled filter: a predicate over rows, or every reason it could not be built.
 *
 * @category models
 */
export type Compiled<Row> = Result.Result<P.Predicate<Row>, A.NonEmptyReadonlyArray<Refusal>>

const readerOf: {
  (name: string): <Row>(metadata: Metadata<Row>) => O.Option<PropertyReader<Row, unknown>>
  <Row>(metadata: Metadata<Row>, name: string): O.Option<PropertyReader<Row, unknown>>
} = dual(2, <Row>(metadata: Metadata<Row>, name: string): O.Option<PropertyReader<Row, unknown>> =>
  A.findFirst(metadata.ordered, (reader) => reader.name === name)
)

// A field of a struct as the row holds it: absent, null or `None` read as nothing, an `Option` read through.
const presentField: {
  (field: string): (value: unknown) => O.Option<unknown>
  (value: unknown, field: string): O.Option<unknown>
} = dual(2, (value: unknown, field: string): O.Option<unknown> => {
  if (!P.hasProperty(value, field)) {
    return O.none()
  }
  const raw: unknown = value[field]
  return O.isOption(raw) ? raw : P.isNullish(raw) ? O.none() : O.some(raw)
})

// A field read from a struct, or from each struct of a list (the port addresses both with the same selector).
const fieldOf: {
  (field: string): (value: unknown) => O.Option<unknown>
  (value: unknown, field: string): O.Option<unknown>
} = dual(2, (value: unknown, field: string): O.Option<unknown> =>
  A.isArray(value)
    ? O.some(A.flatMap(value, (element) => O.toArray(fieldOf(element, field))))
    : presentField(value, field)
)

/**
 * Reads what a selector addresses in a row, absence removed. A title or primary key selector reads the object type's
 * own; a struct field is read field by field, element by element for a list of structs.
 *
 * @category getters
 */
export const readSelected =
  <Row>(metadata: Metadata<Row>) =>
  (selector: PropertySelector): ((row: Row) => O.Option<unknown>) => {
    const byName = (name: string) =>
      O.match(readerOf(metadata, name), {
        onNone: () => (): O.Option<unknown> => O.none(),
        onSome: (reader) => reader.value
      })
    return PropertySelector.match(selector, {
      Property: ({ apiName }) => byName(apiName),
      TitleProperty: () => byName(metadata.objectType.titleProperty),
      PrimaryKeyProperty: () => byName(metadata.objectType.primaryKey),
      StructField: ({ propertyApiName, structFieldApiName }) => {
        const read = byName(propertyApiName)
        return (row: Row) => O.flatMap(read(row), (value) => fieldOf(value, structFieldApiName))
      }
    })
  }

// A title or primary key selector names the object type's property, so the port's check (which cannot tell their
// type from the property table alone) checks the property they name.
const named: {
  (selector: PropertySelector): <Row>(metadata: Metadata<Row>) => PropertySelector
  <Row>(metadata: Metadata<Row>, selector: PropertySelector): PropertySelector
} = dual(2, <Row>(metadata: Metadata<Row>, selector: PropertySelector): PropertySelector =>
  PropertySelector.matchOrElse(
    selector,
    {
      TitleProperty: () => PropertyByName.make({ apiName: metadata.objectType.titleProperty }),
      PrimaryKeyProperty: () => PropertyByName.make({ apiName: metadata.objectType.primaryKey })
    },
    () => selector
  )
)

const retarget: {
  (filter: ObjectFilter): <Row>(metadata: Metadata<Row>) => ObjectFilter
  <Row>(metadata: Metadata<Row>, filter: ObjectFilter): ObjectFilter
} = dual(2, <Row>(metadata: Metadata<Row>, filter: ObjectFilter): ObjectFilter =>
  foldFilter<ObjectFilter>(filter, {
    property: (leaf) => ({ ...leaf, property: named(metadata, leaf.property) }),
    and: (filters) => And.make({ filters }),
    or: (filters) => Or.make({ filters }),
    not: (inner) => Not.make({ filter: inner })
  })
)

// Every scalar a value holds: the value itself, or each element of a list, all the way down.
const elementsOf = (value: unknown): ReadonlyArray<unknown> =>
  A.isArray(value) ? A.flatMap(value, elementsOf) : A.of(value)

// The operands a leaf compares with, as written.
const operandsOf: (leaf: PropertyFilter) => ReadonlyArray<ScalarValue> = PropertyFilter.match({
  Lt: ({ value }) => A.of(value),
  Gt: ({ value }) => A.of(value),
  Lte: ({ value }) => A.of(value),
  Gte: ({ value }) => A.of(value),
  Eq: ({ value }) => A.of(value),
  In: ({ value }) => value,
  IsNull: () => A.empty(),
  Contains: ({ value }) => A.of(value),
  ContainsText: ({ value }) => A.of(value),
  StartsWith: ({ value }) => A.of(value),
  EndsWith: ({ value }) => A.of(value)
})

// The three text leaves: an empty text (or only spaces) is in every text, so it would keep every row with a value.
// It is refused as unreadable, as the filter popup refuses it.
const isTextLeaf = PropertyFilter.isAnyOf(["ContainsText", "StartsWith", "EndsWith"])
const emptyText = "An empty text matches every value; type the text to look for."

// Each operand read as the property's data type, once; every operand that cannot be read is a refusal.
const decodeOperands: {
  (
    type: PropertyType
  ): (leaf: PropertyFilter) => Result.Result<ReadonlyArray<unknown>, A.NonEmptyReadonlyArray<Refusal>>
  (leaf: PropertyFilter, type: PropertyType): Result.Result<ReadonlyArray<unknown>, A.NonEmptyReadonlyArray<Refusal>>
} = dual(
  2,
  (
    leaf: PropertyFilter,
    type: PropertyType
  ): Result.Result<ReadonlyArray<unknown>, A.NonEmptyReadonlyArray<Refusal>> => {
    const decode = S.decodeUnknownResult(operandCodec(type))
    const unreadable: {
      (message: string): (operand: ScalarValue) => OperandUnreadable
      (operand: ScalarValue, message: string): OperandUnreadable
    } = dual(2, (operand: ScalarValue, message: string): OperandUnreadable =>
      OperandUnreadable.make({ property: leaf.property, operator: leaf.type, operand, message })
    )
    const results = A.map(operandsOf(leaf), (operand) =>
      isTextLeaf(leaf) && P.isString(operand) && isBlankText(operand)
        ? Result.fail(unreadable(operand, emptyText))
        : Result.mapError(decode(operand), (error) => unreadable(operand, error.message))
    )
    const refused = A.getFailures(results)
    return A.isReadonlyArrayNonEmpty(refused) ? Result.fail(refused) : Result.succeed(A.getSuccesses(results))
  }
)

// One test of a row's value, `candidate`, against one decoded operand.
type Compare = {
  (operand: unknown): (candidate: unknown) => boolean
  (candidate: unknown, operand: unknown): boolean
}

// The three text leaves fold both sides (capitals and accents ignored, `fold`) and "is" on text is exact (a code), as
// decided (text-matches-with-capitals-and-accents-ignored). PROVISIONAL R13, the rest, not asked: the filter's
// orderings on text (less than, greater than) use the sort's collator;
// the decision "text sorts in the persons language" decides the sort only, and the filter's orderings are
// assumed to follow it.
const textTest: {
  (test: (value: string, operand: string) => boolean): (locale: LocaleTag) => Compare
  (locale: LocaleTag, test: (value: string, operand: string) => boolean): Compare
} = dual(2, (locale: LocaleTag, test: (value: string, operand: string) => boolean): Compare =>
  dual(
    2,
    (candidate: unknown, operand: unknown): boolean =>
      P.isString(candidate) && P.isString(operand) && test(fold(locale)(candidate), fold(locale)(operand))
  )
)

// One leaf's test of one non-blank value of the row against one decoded operand.
const comparisonOf: {
  (scalar: Scalar, locale: LocaleTag): (leaf: PropertyFilter) => Compare
  (leaf: PropertyFilter, scalar: Scalar, locale: LocaleTag): Compare
} = dual(3, (leaf: PropertyFilter, scalar: Scalar, locale: LocaleTag): Compare => {
  const order = (holds: (sign: number) => boolean): Compare =>
    dual(2, (candidate: unknown, operand: unknown): boolean => holds(scalar.order(candidate, operand)))
  const equals: Compare = dual(2, scalar.equals)
  return PropertyFilter.match(leaf, {
    Lt: () => order((sign) => sign < 0),
    Gt: () => order((sign) => sign > 0),
    Lte: () => order((sign) => sign <= 0),
    Gte: () => order((sign) => sign >= 0),
    Eq: () => equals,
    In: () => equals,
    Contains: () => equals,
    IsNull: (): Compare => dual(2, (_candidate: unknown, _operand: unknown): boolean => false),
    ContainsText: () => textTest(locale, (value, operand) => Str.includes(operand)(value)),
    StartsWith: () => textTest(locale, (value, operand) => Str.startsWith(operand)(value)),
    EndsWith: () => textTest(locale, (value, operand) => Str.endsWith(operand)(value))
  })
})

// A leaf over rows. A blank never matches a comparison; `IsNull` asks only whether the value is blank. On a list (or
// a field of a list of structs) a comparison matches when some element matches; `In` with no values matches every row,
// as the port says.
const leafPredicate: {
  <Row>(
    read: (row: Row) => O.Option<unknown>,
    type: PropertyType,
    operands: ReadonlyArray<unknown>,
    locale: LocaleTag
  ): (leaf: PropertyFilter) => P.Predicate<Row>
  <Row>(
    leaf: PropertyFilter,
    read: (row: Row) => O.Option<unknown>,
    type: PropertyType,
    operands: ReadonlyArray<unknown>,
    locale: LocaleTag
  ): P.Predicate<Row>
} = dual(
  5,
  <Row>(
    leaf: PropertyFilter,
    read: (row: Row) => O.Option<unknown>,
    type: PropertyType,
    operands: ReadonlyArray<unknown>,
    locale: LocaleTag
  ): P.Predicate<Row> => {
    if (PropertyFilter.guards.IsNull(leaf)) {
      const wanted = leaf.value
      const blank = isBlankFor(isValueOf(type))
      return (row) => blank(read(row)) === wanted
    }
    if (PropertyFilter.guards.In(leaf) && A.isReadonlyArrayEmpty(operands)) {
      return () => true
    }
    return O.match(sortable(operandType(type), locale), {
      // Only `IsNull` applies to a group of fields: the port's check refused any other leaf before this.
      onNone: (): P.Predicate<Row> => () => false,
      onSome: (scalar) => {
        const compare = comparisonOf(leaf, scalar, locale)
        return (row) =>
          O.match(read(row), {
            onNone: () => false,
            onSome: (value) =>
              A.some(
                A.filter(elementsOf(value), (element) => !isBlankFor(scalar.is)(O.some(element))),
                (candidate) => A.some(operands, (operand) => compare(candidate, operand))
              )
          })
      }
    })
  }
)

const combine: {
  <Row>(
    join: (predicates: ReadonlyArray<P.Predicate<Row>>) => P.Predicate<Row>
  ): (results: ReadonlyArray<Compiled<Row>>) => Compiled<Row>
  <Row>(
    results: ReadonlyArray<Compiled<Row>>,
    join: (predicates: ReadonlyArray<P.Predicate<Row>>) => P.Predicate<Row>
  ): Compiled<Row>
} = dual(
  2,
  <Row>(
    results: ReadonlyArray<Compiled<Row>>,
    join: (predicates: ReadonlyArray<P.Predicate<Row>>) => P.Predicate<Row>
  ): Compiled<Row> => {
    const refused = A.flatten(A.getFailures(results))
    return A.isReadonlyArrayNonEmpty(refused) ? Result.fail(refused) : Result.succeed(join(A.getSuccesses(results)))
  }
)

/**
 * Compiles the port's filter tree to one predicate over rows. The tree is held to the port's `checkFilter` first; then
 * every operand is read once with the port's `operandCodec` for its property's type. Every refusal of either is kept,
 * none skipped. `Not` is two-valued: "is not" keeps the rows where the value is blank.
 *
 * @category getters
 */
export const compileFilter: {
  /**
   * Data-last: the metadata and the person's language first, for a pipe from the filter.
   *
   * **Example** (Keep the rows counted in Each)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { compileFilter } from "@inventory/data-table/Evaluate.rules"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String, unit: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * const keeps = Result.flatMap(metadata, (found) => pipe(FilterBehavior.eq("unit", "EA"), compileFilter(found, "en")))
   * Result.map(keeps, (keep) => keep({ sku: "A", name: "Bolt", unit: "EA" })) // => Result.succeed(true)
   * ```
   */
  <Row>(metadata: Metadata<Row>, locale: LocaleTag): (filter: ObjectFilter) => Compiled<Row>
  /**
   * Data-first: the filter, the metadata and the person's language.
   *
   * **Example** (A filter on a column the row lacks is refused)
   *
   * ```ts
   * import * as Result from "effect/Result"
   * import * as S from "effect/Schema"
   * import * as FilterBehavior from "@beep/table-schema/FilterBehavior"
   * import { compileFilter } from "@inventory/data-table/Evaluate.rules"
   * import { Metadata } from "@inventory/data-table/Metadata.rules"
   * import { ValueTypes } from "@inventory/data-table/ValueType.rules"
   *
   * const Item = S.Struct({ sku: S.String, name: S.String })
   * const metadata = Metadata.fromSchema(Item, ValueTypes.empty, { primaryKey: "sku", titleProperty: "name" })
   * Result.map(metadata, (found) => Result.isFailure(compileFilter(FilterBehavior.eq("colour", "red"), found, "en"))) // => Result.succeed(true)
   * ```
   */
  <Row>(filter: ObjectFilter, metadata: Metadata<Row>, locale: LocaleTag): Compiled<Row>
} = dual(3, <Row>(filter: ObjectFilter, metadata: Metadata<Row>, locale: LocaleTag): Compiled<Row> => {
  const tree = retarget(metadata, filter)
  const violations = checkFilter(tree, metadata.objectType.properties)
  if (A.isReadonlyArrayNonEmpty(violations)) {
    return Result.fail(violations)
  }
  const resolve = selectedType(metadata.objectType.properties)
  const reader = readSelected(metadata)
  return foldFilter<Compiled<Row>>(tree, {
    property: (leaf) =>
      pipe(
        resolve(leaf.property),
        O.flatten,
        O.match({
          // The check above resolved every selector; this cannot happen, and is said rather than skipped.
          onNone: (): Compiled<Row> =>
            Result.fail(A.of(UnknownProperty.make({ property: leaf.property, operator: leaf.type }))),
          onSome: (type) =>
            Result.map(decodeOperands(leaf, type), (operands) =>
              leafPredicate(leaf, reader(leaf.property), type, operands, locale)
            )
        })
      ),
    and: (results) => combine(results, (predicates) => (row) => A.every(predicates, (test) => test(row))),
    or: (results) => combine(results, (predicates) => (row) => A.some(predicates, (test) => test(row))),
    not: (result) => Result.map(result, (test) => (row) => !test(row))
  })
})

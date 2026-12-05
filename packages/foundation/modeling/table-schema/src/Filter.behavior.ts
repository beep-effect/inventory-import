/**
 * Constructors for every filter operator, the logical combinators and the fold over a filter tree.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as A from "effect/Array"
import { dual, identity } from "effect/Function"
import * as P from "effect/Predicate"

import type { PropertyFilter } from "./Filter.model.ts"
import {
  And,
  Contains,
  ContainsText,
  EndsWith,
  Equals,
  GreaterThan,
  GreaterThanOrEqual,
  IsNull,
  LessThan,
  LessThanOrEqual,
  Not,
  ObjectFilter,
  OneOf,
  Or,
  StartsWith
} from "./Filter.model.ts"
import { PropertyApiName } from "./Identifier.model.ts"
import type { PropertySelector } from "./Property.model.ts"
import { PropertyByName } from "./Property.model.ts"
import type { ScalarValue } from "./Value.model.ts"

type PropertyNameOrSelector = string | PropertySelector

/**
 * Turns a property reference into a selector: a bare API name selects the property of that name.
 *
 * **Example** (Select a property by its bare name)
 *
 * ```ts import.meta.vitest name="Select a property by its bare name"
 * import { TitleProperty } from "./Property.model.ts"
 * import { toSelector } from "./Filter.behavior.ts"
 *
 * const kinds = [toSelector("fullName").type, toSelector(TitleProperty.make({})).type]
 * kinds // => ["Property", "TitleProperty"]
 * ```
 *
 * @throws When a bare name is the empty string.
 * @category constructors
 * @since 0.0.0
 */
export const toSelector = (property: PropertyNameOrSelector): PropertySelector =>
  P.isString(property) ? PropertyByName.make({ apiName: PropertyApiName.make(property) }) : property

// One definition of the two call shapes shared by every operator that takes a property and one operand.
const withOperand = <Operand, Filter>(
  make: (property: PropertySelector, operand: Operand) => Filter
): {
  (operand: Operand): (property: PropertyNameOrSelector) => Filter
  (property: PropertyNameOrSelector, operand: Operand): Filter
} => dual(2, (property: PropertyNameOrSelector, operand: Operand): Filter => make(toSelector(property), operand))

// -----------------------------------------------------------------------------
// Comparison, membership and null tests
// -----------------------------------------------------------------------------

/**
 * Filter for objects whose property is less than a value.
 *
 * **Example** (Keep ages below 65)
 *
 * ```ts import.meta.vitest name="Keep ages below 65"
 * import { lt } from "./Filter.behavior.ts"
 *
 * const young = lt("age", 65)
 * const parts = [young.type, young.value]
 * parts // => ["Lt", 65]
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const lt = withOperand((property, value: ScalarValue) => LessThan.make({ property, value }))

/**
 * Filter for objects whose property is greater than a value.
 *
 * **Example** (Keep ages above 21 in a pipeline)
 *
 * ```ts import.meta.vitest name="Keep ages above 21 in a pipeline"
 * import { pipe } from "effect/Function"
 * import { gt } from "./Filter.behavior.ts"
 *
 * const adult = pipe("age", gt(21))
 * const parts = [adult.type, adult.property.type, adult.value]
 * parts // => ["Gt", "Property", 21]
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const gt = withOperand((property, value: ScalarValue) => GreaterThan.make({ property, value }))

/**
 * Filter for objects whose property is less than or equal to a value.
 *
 * **Example** (Keep prices up to a ceiling)
 *
 * ```ts import.meta.vitest name="Keep prices up to a ceiling"
 * import { lte } from "./Filter.behavior.ts"
 *
 * const affordable = lte("price", 9.99)
 * const parts = [affordable.type, affordable.value]
 * parts // => ["Lte", 9.99]
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const lte = withOperand((property, value: ScalarValue) => LessThanOrEqual.make({ property, value }))

/**
 * Filter for objects whose property is greater than or equal to a value.
 *
 * @category constructors
 * @since 0.0.0
 */
export const gte = withOperand((property, value: ScalarValue) => GreaterThanOrEqual.make({ property, value }))

/**
 * Filter for objects whose property equals a value.
 *
 * @category constructors
 * @since 0.0.0
 */
export const eq = withOperand((property, value: ScalarValue) => Equals.make({ property, value }))

/**
 * Filter for objects whose property does not equal a value.
 *
 * **Details**
 *
 * The wire has no "not equals" member, so this is the negation of an equality.
 *
 * @category constructors
 * @since 0.0.0
 */
export const ne = withOperand((property, value: ScalarValue) => Not.make({ filter: Equals.make({ property, value }) }))

/**
 * Filter for objects whose property equals any of the listed values.
 *
 * **Gotchas**
 *
 * An empty list matches every object, not none.
 *
 * **Example** (Match any of several offices)
 *
 * ```ts import.meta.vitest name="Match any of several offices"
 * import { oneOf } from "./Filter.behavior.ts"
 *
 * const coastal = oneOf("office", ["Seattle", "Boston"])
 * const parts = [coastal.type, coastal.value]
 * parts // => ["In", ["Seattle", "Boston"]]
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const oneOf = withOperand((property, value: ReadonlyArray<ScalarValue>) => OneOf.make({ property, value }))

/**
 * Filter for objects whose property has no value.
 *
 * **Example** (Find objects without a manager)
 *
 * ```ts import.meta.vitest name="Find objects without a manager"
 * import { isNull } from "./Filter.behavior.ts"
 *
 * const unmanaged = isNull("manager")
 * const parts = [unmanaged.type, unmanaged.value]
 * parts // => ["IsNull", true]
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const isNull = (property: PropertyNameOrSelector): IsNull =>
  IsNull.make({ property: toSelector(property), value: true })

/**
 * Filter for objects whose property has a value.
 *
 * **Example** (Find objects with a manager)
 *
 * ```ts import.meta.vitest name="Find objects with a manager"
 * import { isNotNull } from "./Filter.behavior.ts"
 *
 * const managed = isNotNull("manager")
 * const parts = [managed.type, managed.value]
 * parts // => ["IsNull", false]
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const isNotNull = (property: PropertyNameOrSelector): IsNull =>
  IsNull.make({ property: toSelector(property), value: false })

/**
 * Filter for objects whose array property contains a value.
 *
 * **Example** (Find objects tagged urgent)
 *
 * ```ts import.meta.vitest name="Find objects tagged urgent"
 * import { contains } from "./Filter.behavior.ts"
 *
 * const urgent = contains("tags", "urgent")
 * const parts = [urgent.type, urgent.value]
 * parts // => ["Contains", "urgent"]
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const contains = withOperand((property, value: ScalarValue) => Contains.make({ property, value }))

/**
 * Filter for objects whose text property contains a value, ignoring case and accents.
 *
 * **Example** (Find names that mention tape)
 *
 * ```ts import.meta.vitest name="Find names that mention tape"
 * import { containsText } from "./Filter.behavior.ts"
 *
 * const tape = containsText("name", "tape")
 * const parts = [tape.type, tape.value]
 * parts // => ["ContainsText", "tape"]
 * ```
 *
 * @category constructors
 */
export const containsText = withOperand((property, value: ScalarValue) => ContainsText.make({ property, value }))

/**
 * Filter for objects whose text property starts with a value, ignoring case and accents.
 *
 * @category constructors
 */
export const startsWith = withOperand((property, value: ScalarValue) => StartsWith.make({ property, value }))

/**
 * Filter for objects whose text property ends with a value, ignoring case and accents.
 *
 * @category constructors
 */
export const endsWith = withOperand((property, value: ScalarValue) => EndsWith.make({ property, value }))

const isAnd = ObjectFilter.isAnyOf(["And"])
const isOr = ObjectFilter.isAnyOf(["Or"])
const isNot = ObjectFilter.isAnyOf(["Not"])

/**
 * Filter for objects that satisfy every listed filter.
 *
 * **Example** (Require every filter of a list)
 *
 * ```ts import.meta.vitest name="Require every filter of a list"
 * import { eq, every, gt } from "./Filter.behavior.ts"
 *
 * const filter = every([gt("age", 21), eq("office", "Seattle")])
 * const parts = [filter.type, filter.filters.length]
 * parts // => ["And", 2]
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const every = (filters: ReadonlyArray<ObjectFilter>): And => And.make({ filters })

/**
 * Filter for objects that satisfy at least one of the listed filters.
 *
 * **Example** (Accept any filter of a list)
 *
 * ```ts import.meta.vitest name="Accept any filter of a list"
 * import { eq, some } from "./Filter.behavior.ts"
 *
 * const filter = some([eq("office", "Seattle"), eq("office", "Boston")])
 * const parts = [filter.type, filter.filters.length]
 * parts // => ["Or", 2]
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const some = (filters: ReadonlyArray<ObjectFilter>): Or => Or.make({ filters })

/**
 * Filter for objects that satisfy both filters.
 *
 * **Details**
 *
 * When the first filter is already a conjunction the second is appended to it,
 * so a chain of `and` produces one flat `and` on the wire instead of a nest.
 *
 * **Example** (Chain conjunctions into one flat filter)
 *
 * ```ts import.meta.vitest name="Chain conjunctions into one flat filter"
 * import { pipe } from "effect/Function"
 * import { and, eq, gt, isNotNull } from "./Filter.behavior.ts"
 *
 * const filter = pipe(gt("age", 21), and(eq("office", "Seattle")), and(isNotNull("manager")))
 * const parts = [filter.type, filter.filters.length]
 * parts // => ["And", 3]
 * ```
 *
 * @category combinators
 * @since 0.0.0
 */
export const and: {
  (that: ObjectFilter): (self: ObjectFilter) => And
  (self: ObjectFilter, that: ObjectFilter): And
} = dual(2, (self: ObjectFilter, that: ObjectFilter): And =>
  And.make({ filters: isAnd(self) ? A.append(self.filters, that) : A.make(self, that) })
)

/**
 * Filter for objects that satisfy either filter.
 *
 * **Details**
 *
 * When the first filter is already a disjunction the second is appended to it,
 * so a chain of `or` produces one flat `or` on the wire instead of a nest.
 *
 * **Example** (Chain disjunctions into one flat filter)
 *
 * ```ts import.meta.vitest name="Chain disjunctions into one flat filter"
 * import { pipe } from "effect/Function"
 * import { eq, or } from "./Filter.behavior.ts"
 *
 * const filter = pipe(eq("office", "Seattle"), or(eq("office", "Boston")), or(eq("office", "Austin")))
 * const parts = [filter.type, filter.filters.length]
 * parts // => ["Or", 3]
 * ```
 *
 * @category combinators
 * @since 0.0.0
 */
export const or: {
  (that: ObjectFilter): (self: ObjectFilter) => Or
  (self: ObjectFilter, that: ObjectFilter): Or
} = dual(2, (self: ObjectFilter, that: ObjectFilter): Or =>
  Or.make({ filters: isOr(self) ? A.append(self.filters, that) : A.make(self, that) })
)

/**
 * Filter for objects that do not satisfy a filter.
 *
 * **Example** (Negate a filter)
 *
 * ```ts import.meta.vitest name="Negate a filter"
 * import { isNull, not } from "./Filter.behavior.ts"
 *
 * const filter = not(isNull("manager"))
 * const parts = [filter.type, filter.filter.type]
 * parts // => ["Not", "IsNull"]
 * ```
 *
 * @category combinators
 * @since 0.0.0
 */
export const not = (filter: ObjectFilter): Not => Not.make({ filter })

// -----------------------------------------------------------------------------
// Folding
// -----------------------------------------------------------------------------

/**
 * One function per shape of a filter tree, each producing a result from the results of its children.
 *
 * @category type-level
 * @since 0.0.0
 */
export interface FilterAlgebra<Result> {
  readonly property: (filter: PropertyFilter) => Result
  readonly and: (results: ReadonlyArray<Result>) => Result
  readonly or: (results: ReadonlyArray<Result>) => Result
  readonly not: (result: Result) => Result
}

/**
 * Reduces a filter tree bottom-up: property tests become results and each combinator combines its children's results.
 *
 * **Details**
 *
 * The fold is total. A walker written with it handles every present and future
 * property operator through the one `property` case and cannot forget a
 * combinator.
 *
 * **Example** (Count the property tests of a filter)
 *
 * ```ts import.meta.vitest name="Count the property tests of a filter"
 * import * as A from "effect/Array"
 * import { identity } from "effect/Function"
 * import { eq, every, foldFilter, gt, ne } from "./Filter.behavior.ts"
 *
 * const sum = (counts: ReadonlyArray<number>): number => A.reduce(counts, 0, (total, count) => total + count)
 * const tests = foldFilter(every([gt("age", 21), ne("office", "Boston"), eq("active", true)]), {
 *   property: () => 1,
 *   and: sum,
 *   or: sum,
 *   not: identity,
 * })
 * tests // => 3
 * ```
 *
 * @category folding
 * @since 0.0.0
 */
export const foldFilter: {
  <Result>(algebra: FilterAlgebra<Result>): (filter: ObjectFilter) => Result
  <Result>(filter: ObjectFilter, algebra: FilterAlgebra<Result>): Result
} = dual(2, <Result>(filter: ObjectFilter, algebra: FilterAlgebra<Result>): Result => {
  const fold = (node: ObjectFilter): Result =>
    isAnd(node)
      ? algebra.and(A.map(node.filters, fold))
      : isOr(node)
        ? algebra.or(A.map(node.filters, fold))
        : isNot(node)
          ? algebra.not(fold(node.filter))
          : algebra.property(node)
  return fold(filter)
})

/**
 * Every property selector a filter tests, in the order the tests appear.
 *
 * **Example** (List the properties a filter depends on)
 *
 * ```ts import.meta.vitest name="List the properties a filter depends on"
 * import * as A from "effect/Array"
 * import { PropertySelector } from "./Property.model.ts"
 * import { eq, every, gt, ne, selectorsOf } from "./Filter.behavior.ts"
 *
 * const name: (selector: PropertySelector) => string = PropertySelector.matchOrElse(
 *   { property: ({ apiName }) => apiName },
 *   () => "?"
 * )
 * const names = A.map(selectorsOf(every([gt("age", 21), ne("office", "Boston"), eq("age", 30)])), name)
 * names // => ["age", "office", "age"]
 * ```
 *
 * @category getters
 * @since 0.0.0
 */
export const selectorsOf: (filter: ObjectFilter) => ReadonlyArray<PropertySelector> = foldFilter<
  ReadonlyArray<PropertySelector>
>({
  property: (filter) => A.of(filter.property),
  and: A.flatten,
  or: A.flatten,
  not: identity
})

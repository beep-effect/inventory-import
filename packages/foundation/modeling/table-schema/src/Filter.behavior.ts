/**
 * Constructors for every filter operator, the logical combinators and the fold over a filter tree.
 *
 * @packageDocumentation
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
 * **Gotchas**
 *
 * When a bare name is the empty string.
 *
 * **Example** (Select a property by its bare name)
 *
 * ```ts
 * import { TitleProperty } from "@beep/table-schema/Property.model"
 * import { toSelector } from "@beep/table-schema/Filter.behavior"
 *
 * const kinds = [toSelector("fullName").type, toSelector(TitleProperty.make({})).type]
 * kinds // => ["Property", "TitleProperty"]
 * ```
 *
 * @category constructors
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
 * ```ts
 * import { lt } from "@beep/table-schema/Filter.behavior"
 *
 * const young = lt("age", 65)
 * const parts = [young.type, young.value]
 * parts // => ["Lt", 65]
 * ```
 *
 * @category constructors
 */
export const lt = withOperand((property, value: ScalarValue) => LessThan.make({ property, value }))

/**
 * Filter for objects whose property is greater than a value.
 *
 * **Example** (Keep ages above 21 in a pipeline)
 *
 * ```ts
 * import { pipe } from "effect/Function"
 * import { gt } from "@beep/table-schema/Filter.behavior"
 *
 * const adult = pipe("age", gt(21))
 * const parts = [adult.type, adult.property.type, adult.value]
 * parts // => ["Gt", "Property", 21]
 * ```
 *
 * @category constructors
 */
export const gt = withOperand((property, value: ScalarValue) => GreaterThan.make({ property, value }))

/**
 * Filter for objects whose property is less than or equal to a value.
 *
 * **Example** (Keep prices up to a ceiling)
 *
 * ```ts
 * import { lte } from "@beep/table-schema/Filter.behavior"
 *
 * const affordable = lte("price", 9.99)
 * const parts = [affordable.type, affordable.value]
 * parts // => ["Lte", 9.99]
 * ```
 *
 * @category constructors
 */
export const lte = withOperand((property, value: ScalarValue) => LessThanOrEqual.make({ property, value }))

/**
 * Filter for objects whose property is greater than or equal to a value.
 *
 * @category constructors
 */
export const gte = withOperand((property, value: ScalarValue) => GreaterThanOrEqual.make({ property, value }))

/**
 * Filter for objects whose property equals a value.
 *
 * @category constructors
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
 * ```ts
 * import { oneOf } from "@beep/table-schema/Filter.behavior"
 *
 * const coastal = oneOf("office", ["Seattle", "Boston"])
 * const parts = [coastal.type, coastal.value]
 * parts // => ["In", ["Seattle", "Boston"]]
 * ```
 *
 * @category constructors
 */
export const oneOf = withOperand((property, value: ReadonlyArray<ScalarValue>) => OneOf.make({ property, value }))

/**
 * Filter for objects whose property has no value.
 *
 * **Example** (Find objects without a manager)
 *
 * ```ts
 * import { isNull } from "@beep/table-schema/Filter.behavior"
 *
 * const unmanaged = isNull("manager")
 * const parts = [unmanaged.type, unmanaged.value]
 * parts // => ["IsNull", true]
 * ```
 *
 * @category constructors
 */
export const isNull = (property: PropertyNameOrSelector): IsNull =>
  IsNull.make({ property: toSelector(property), value: true })

/**
 * Filter for objects whose property has a value.
 *
 * **Example** (Find objects with a manager)
 *
 * ```ts
 * import { isNotNull } from "@beep/table-schema/Filter.behavior"
 *
 * const managed = isNotNull("manager")
 * const parts = [managed.type, managed.value]
 * parts // => ["IsNull", false]
 * ```
 *
 * @category constructors
 */
export const isNotNull = (property: PropertyNameOrSelector): IsNull =>
  IsNull.make({ property: toSelector(property), value: false })

/**
 * Filter for objects whose array property contains a value.
 *
 * **Example** (Find objects tagged urgent)
 *
 * ```ts
 * import { contains } from "@beep/table-schema/Filter.behavior"
 *
 * const urgent = contains("tags", "urgent")
 * const parts = [urgent.type, urgent.value]
 * parts // => ["Contains", "urgent"]
 * ```
 *
 * @category constructors
 */
export const contains = withOperand((property, value: ScalarValue) => Contains.make({ property, value }))

/**
 * Filter for objects whose text property contains a value, ignoring case and accents.
 *
 * **Example** (Find names that mention tape)
 *
 * ```ts
 * import { containsText } from "@beep/table-schema/Filter.behavior"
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
 * ```ts
 * import { eq, every, gt } from "@beep/table-schema/Filter.behavior"
 *
 * const filter = every([gt("age", 21), eq("office", "Seattle")])
 * const parts = [filter.type, filter.filters.length]
 * parts // => ["And", 2]
 * ```
 *
 * @category constructors
 */
export const every = (filters: ReadonlyArray<ObjectFilter>): And => And.make({ filters })

/**
 * Filter for objects that satisfy at least one of the listed filters.
 *
 * **Example** (Accept any filter of a list)
 *
 * ```ts
 * import { eq, some } from "@beep/table-schema/Filter.behavior"
 *
 * const filter = some([eq("office", "Seattle"), eq("office", "Boston")])
 * const parts = [filter.type, filter.filters.length]
 * parts // => ["Or", 2]
 * ```
 *
 * @category constructors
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
 * @category combinators
 */
export const and: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Chain conjunctions into one flat filter)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { and, eq, gt, isNotNull } from "@beep/table-schema/Filter.behavior"
   *
   * const filter = pipe(gt("age", 21), and(eq("office", "Seattle")), and(isNotNull("manager")))
   * const parts = [filter.type, filter.filters.length]
   * parts // => ["And", 3]
   * ```
   */
  (that: ObjectFilter): (self: ObjectFilter) => And
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Join two tests)
   *
   * ```ts
   * import { and, eq, gt } from "@beep/table-schema/Filter.behavior"
   *
   * const filter = and(gt("age", 21), eq("office", "Seattle"))
   * const parts = [filter.type, filter.filters.length]
   * parts // => ["And", 2]
   * ```
   */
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
 * @category combinators
 */
export const or: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Chain disjunctions into one flat filter)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { eq, or } from "@beep/table-schema/Filter.behavior"
   *
   * const filter = pipe(eq("office", "Seattle"), or(eq("office", "Boston")), or(eq("office", "Austin")))
   * const parts = [filter.type, filter.filters.length]
   * parts // => ["Or", 3]
   * ```
   */
  (that: ObjectFilter): (self: ObjectFilter) => Or
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Offer two offices)
   *
   * ```ts
   * import { eq, or } from "@beep/table-schema/Filter.behavior"
   *
   * const filter = or(eq("office", "Seattle"), eq("office", "Boston"))
   * const parts = [filter.type, filter.filters.length]
   * parts // => ["Or", 2]
   * ```
   */
  (self: ObjectFilter, that: ObjectFilter): Or
} = dual(2, (self: ObjectFilter, that: ObjectFilter): Or =>
  Or.make({ filters: isOr(self) ? A.append(self.filters, that) : A.make(self, that) })
)

/**
 * Filter for objects that do not satisfy a filter.
 *
 * **Example** (Negate a filter)
 *
 * ```ts
 * import { isNull, not } from "@beep/table-schema/Filter.behavior"
 *
 * const filter = not(isNull("manager"))
 * const parts = [filter.type, filter.filter.type]
 * parts // => ["Not", "IsNull"]
 * ```
 *
 * @category combinators
 */
export const not = (filter: ObjectFilter): Not => Not.make({ filter })

// -----------------------------------------------------------------------------
// Folding
// -----------------------------------------------------------------------------

/**
 * One function per shape of a filter tree, each producing a result from the results of its children.
 *
 * @category models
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
 * @category combinators
 */
export const foldFilter: {
  /**
   * Data-last: the arguments other than the value it reads, for a pipe.
   *
   * **Example** (Measure how deep the negations go, in a pipe)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import * as Num from "effect/Number"
   * import { eq, foldFilter, not } from "@beep/table-schema/Filter.behavior"
   *
   * const deepest = (depths: ReadonlyArray<number>): number => A.reduce(depths, 0, (most, next) => Num.max(most, next))
   * const depth = pipe(
   *   not(not(eq("office", "Boston"))),
   *   foldFilter({ property: () => 0, and: deepest, or: deepest, not: (inner: number) => inner + 1 })
   * )
   * depth // => 2
   * ```
   */
  <Result>(algebra: FilterAlgebra<Result>): (filter: ObjectFilter) => Result
  /**
   * Data-first: the value it reads, then the other arguments.
   *
   * **Example** (Count the property tests of a filter)
   *
   * ```ts
   * import { identity } from "effect/Function"
   * import * as Num from "effect/Number"
   * import { eq, every, foldFilter, gt, ne } from "@beep/table-schema/Filter.behavior"
   *
   * const sum = (counts: ReadonlyArray<number>): number => Num.sumAll(counts)
   * const tests = foldFilter(every([gt("age", 21), ne("office", "Boston"), eq("active", true)]), {
   *   property: () => 1,
   *   and: sum,
   *   or: sum,
   *   not: identity,
   * })
   * tests // => 3
   * ```
   */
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
 * ```ts
 * import * as A from "effect/Array"
 * import { PropertySelector } from "@beep/table-schema/Property.model"
 * import { eq, every, gt, ne, selectorsOf } from "@beep/table-schema/Filter.behavior"
 *
 * const name: (selector: PropertySelector) => string = PropertySelector.matchOrElse(
 *   { Property: ({ apiName }) => apiName },
 *   () => "?"
 * )
 * const names = A.map(selectorsOf(every([gt("age", 21), ne("office", "Boston"), eq("age", 30)])), name)
 * names // => ["age", "office", "age"]
 * ```
 *
 * @category getters
 */
export const selectorsOf: (filter: ObjectFilter) => ReadonlyArray<PropertySelector> = foldFilter<
  ReadonlyArray<PropertySelector>
>({
  property: (filter) => A.of(filter.property),
  and: A.flatten,
  or: A.flatten,
  not: identity
})

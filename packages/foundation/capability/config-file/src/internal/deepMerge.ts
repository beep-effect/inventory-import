/**
 * The deep merge `layeredMerge` combines plain records with: keys already present win, compatible nested records merge
 * field-wise, and every other value is taken whole.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

type Ancestors = ReadonlyArray<readonly [object, object, Record<PropertyKey, unknown>]>

/**
 * Whether a value is a true plain object: `{}` or `Object.create(null)`.
 *
 * **Details**
 *
 * Class instances, `Date`, `Map`, `Set`, `RegExp` and arrays are values, not merge targets. This is deliberately
 * narrower than `typeof v === "object"`: a `Date` spread into a fresh object loses every internal slot, and a class
 * instance needs its constructor-made private state, which a copied prototype cannot supply. Merging is gated on this
 * predicate so values of those kinds stay atomic and the higher-priority source wins them whole.
 *
 * @category predicates
 */
export const isPlainObject = (value: unknown): value is Record<PropertyKey, unknown> => {
  if (!P.isObjectKeyword(value) || P.isFunction(value) || A.isArray(value)) return false
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || P.isNull(proto)
}

/**
 * Whether two values may be merged: both plain records that share a prototype.
 *
 * **Details**
 *
 * Class instances are atomic, even when their prototypes match. A document decoded through `Schema.Class` keeps its
 * identity and private state because the higher-priority instance is returned intact.
 *
 * @category predicates
 */
export const canMerge: {
  /**
   * Data-last: the second value first, giving a predicate of the first.
   *
   * **Example** (Test a record against an array in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { canMerge } from "./deepMerge.ts"
   *
   * pipe({ port: 1 }, canMerge([1])) // => false
   * ```
   */
  (b: unknown): (a: unknown) => boolean
  /**
   * Data-first: both values.
   *
   * **Example** (Test two plain records)
   *
   * ```ts
   * import { canMerge } from "./deepMerge.ts"
   *
   * canMerge({ port: 1 }, { host: "localhost" }) // => true
   * ```
   */
  (a: unknown, b: unknown): boolean
} = dual(
  2,
  (a: unknown, b: unknown): boolean =>
    isPlainObject(a) && isPlainObject(b) && Object.getPrototypeOf(a) === Object.getPrototypeOf(b)
)

interface DataProperty {
  readonly target: Record<PropertyKey, unknown>
  readonly key: PropertyKey
  readonly value: unknown
}

interface MergeStep {
  readonly target: object
  readonly source: object
  readonly ancestors: Ancestors
}

interface LowerPriorityKey {
  readonly result: Record<PropertyKey, unknown>
  readonly key: string | symbol
  readonly sourceValue: unknown
  readonly active: Ancestors
}

const defineDataProperty = ({ key, target, value }: DataProperty): void => {
  Object.defineProperty(target, key, { value, writable: true, enumerable: true, configurable: true })
}

const copyableKeys = (record: Record<PropertyKey, unknown>): ReadonlyArray<string | symbol> =>
  A.filter(
    Reflect.ownKeys(record),
    (key) => key !== "__proto__" && Object.prototype.propertyIsEnumerable.call(record, key)
  )

const mergeRecords = ({ ancestors, source, target }: MergeStep): object => {
  if (!isPlainObject(target) || !isPlainObject(source) || !canMerge(target, source)) return target
  const previous = A.findFirst(ancestors, ([higher, lower]) => higher === target && lower === source)
  if (O.isSome(previous)) return previous.value[2]
  const result: Record<PropertyKey, unknown> = { __proto__: Object.getPrototypeOf(target) }
  const active = A.prepend(ancestors, [target, source, result] as const)
  // Keys are written with `defineProperty`, so a key named like an inherited setter is stored as data, never run.
  for (const key of copyableKeys(target)) {
    defineDataProperty({ target: result, key, value: target[key] })
  }
  for (const key of copyableKeys(source)) {
    mergeLowerPriorityKey({ result, key, sourceValue: source[key], active })
  }
  return result
}

const mergeLowerPriorityKey = ({ active, key, result, sourceValue }: LowerPriorityKey): void => {
  if (!R.has(result, key)) {
    defineDataProperty({ target: result, key, value: sourceValue })
    return
  }
  const targetValue = result[key]
  if (isPlainObject(targetValue) && isPlainObject(sourceValue)) {
    defineDataProperty({
      target: result,
      key,
      value: mergeRecords({ target: targetValue, source: sourceValue, ancestors: active })
    })
  }
}

interface MergeRequest<T extends object> {
  readonly target: T
  readonly source: object
}

// A merge either hands `target` back or builds a record on `target`'s own prototype holding its keys, so it is a `T`:
// the overload says so where an implementation's wider return could not.
function mergeInto<T extends object>(request: MergeRequest<T>): T
function mergeInto(request: MergeRequest<object>): object {
  return mergeRecords({ target: request.target, source: request.source, ancestors: [] })
}

/**
 * `source` merged into `target`: keys already present on `target` win, compatible plain records merge, and every other
 * value is atomic.
 *
 * **Details**
 *
 * When either input is not a plain record or their prototypes differ, `target` is returned intact. This preserves
 * class identity, private-field brands and internal slots. Otherwise the result keeps `target`'s plain-record
 * prototype.
 *
 * Only own enumerable string and symbol keys are copied, as inert data properties. Inherited and non-enumerable fields
 * are excluded, and the string `__proto__` is filtered. An inherited getter on `target` never shadows an own key on
 * `source`; neither input is mutated.
 *
 * @category combinators
 */
export const deepMerge: {
  /**
   * Data-last: the lower-priority source first, giving a function of the target.
   *
   * **Example** (Fill missing keys in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { deepMerge } from "./deepMerge.ts"
   *
   * const target: { readonly port: number; readonly host?: string } = { port: 8080 }
   * pipe(target, deepMerge({ port: 80, host: "localhost" })) // => { port: 8080, host: "localhost" }
   * ```
   */
  (source: object): <T extends object>(target: T) => T
  /**
   * Data-first: the higher-priority target and the lower-priority source.
   *
   * **Example** (Fill missing keys from a base)
   *
   * ```ts
   * import { deepMerge } from "./deepMerge.ts"
   *
   * const target: { readonly port: number; readonly host?: string } = { port: 8080 }
   * deepMerge(target, { port: 80, host: "localhost" }) // => { port: 8080, host: "localhost" }
   * ```
   */
  <T extends object>(target: T, source: object): T
} = dual(2, <T extends object>(target: T, source: object): T => mergeInto({ target, source }))

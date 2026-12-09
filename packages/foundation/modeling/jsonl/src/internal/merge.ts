/**
 * Pollution-safe shallow merge for `appendPatch`.
 *
 * **Details**
 *
 * Follows the deep-merge recipe of `@effected/config-file`, minus
 * the recursion: `appendPatch` is a **shallow** merge by decision, so a nested
 * object in the patch replaces the one beneath it rather than merging into it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

/**
 * Keys that must never be copied from either side.
 *
 * **Details**
 *
 * `__proto__` reaches `Object.prototype`'s inherited accessor; `constructor`
 * and `prototype` are the neighbouring escape hatches. Filtering only the
 * *patch* would not be enough — the base is decoded journal data, which an
 * external writer controls just as directly.
 */
const FORBIDDEN = HashSet.make("__proto__", "constructor", "prototype")

const isBuiltInContainer = (value: unknown): boolean =>
  P.isDate(value) ||
  P.isRegExp(value) ||
  P.isError(value) ||
  P.isMap(value) ||
  P.isSet(value) ||
  P.isUint8Array(value) ||
  P.isPromise(value)

const isBoxedPrimitive = (value: unknown): boolean =>
  value instanceof Number || value instanceof String || value instanceof Boolean

const hasPlainObjectTag = (value: unknown): boolean =>
  !P.hasProperty(value, Symbol.toStringTag) ||
  !P.isString(value[Symbol.toStringTag]) ||
  value[Symbol.toStringTag] === "Object"

/**
 * Whether a value can take part in a merge at all.
 *
 * **Details**
 *
 * Record-**like**, deliberately: a decoded `Schema.Class` payload is a class
 * instance, and excluding those would make the kit's dominant payload idiom
 * silently unpatchable. Arrays, `Date`s, scalars and `null` are excluded —
 * Effect predicates exclude arrays and built-in containers while retaining
 * ordinary records and decoded class instances.
 *
 * **Example** (Distinguish records from arrays)
 *
 * ```ts
 * import { isRecordLike } from "./merge.ts";
 * isRecordLike({count:1}) // => true
 * isRecordLike([]) // => false
 * ```
 *
 * @category predicates
 */
export const isRecordLike = (value: unknown): value is Record<string, unknown> =>
  P.isObject(value) && !isBuiltInContainer(value) && !isBoxedPrimitive(value) && hasPlainObjectTag(value)

/**
 * Whether `patch` may be merged into `base`.
 *
 * **Details**
 *
 * It is asymmetric, and deliberately unlike `@effected/config-file`'s `canMerge`.
 * There, two *peer documents* are merged and requiring an identical prototype
 * keeps the merge honest. Here the patch is a caller-supplied **partial** —
 * `{ round: 2 }` written at the call site — so it is a plain literal even when
 * the base is a decoded `Schema.Class` instance. A symmetric same-prototype
 * test would therefore reject exactly the case that matters most and fall back
 * to replacement, which is the silent-loss trap this guard exists to close.
 *
 * So: both must be record-like, and the patch must not bring a *conflicting*
 * prototype — it is either a plain object (the normal case) or shares the
 * base's. Two instances of different classes do not merge.
 *
 * @category predicates
 */
export const canMerge: {
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Check a partial patch)
   *
   * ```ts
   * import { canMerge } from "./merge.ts";
   * canMerge({count:1,label:"a"},{count:2}) // => true
   * ```
   */
  (base: unknown, patch: unknown): boolean
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Check a partial patch, data-last)
   *
   * ```ts
   * import { canMerge } from "./merge.ts";
   * import { pipe } from "effect/Function";
   *
   * pipe({ count: 1, label: "a" }, canMerge({ count: 2 })) // => true
   * ```
   */
  (patch: unknown): (base: unknown) => boolean
} = dual(2, (base: unknown, patch: unknown): boolean => {
  if (!isRecordLike(base) || !isRecordLike(patch)) {
    return false
  }
  const patchProto = Reflect.getPrototypeOf(patch)
  return (
    patchProto === Reflect.getPrototypeOf({}) || P.isNull(patchProto) || patchProto === Reflect.getPrototypeOf(base)
  )
})

const isCopyableKey = (key: string): boolean =>
  !HashSet.has(FORBIDDEN, key) && !Str.startsWith("~effect/Schema/Class/")(key)

const safeFields = (value: Record<string, unknown>): Record<string, unknown> => {
  const keysFilteredBeforeAnyRead = A.filter(R.keys(value), isCopyableKey)
  return R.fromEntries(A.map(keysFilteredBeforeAnyRead, (key) => Tuple.make(key, value[key])))
}

const inheritedClassMarkerNames = (base: Record<string, unknown>): Record<string, unknown> => {
  let markers: ReadonlyArray<readonly [string, string]> = []
  let prototype = Reflect.getPrototypeOf(base)
  while (P.isNotNull(prototype)) {
    markers = A.appendAll(
      markers,
      A.map(
        A.filter(A.filter(Reflect.ownKeys(prototype), P.isString), Str.startsWith("~effect/Schema/Class/")),
        (key) => Tuple.make(key, key)
      )
    )
    prototype = Reflect.getPrototypeOf(prototype)
  }
  return R.fromEntries(markers)
}

/**
 * Shallow-merge `patch` over `base`, with `patch` winning.
 *
 * **Details**
 *
 * Copies only safe own enumerable fields into a plain record. Record filtering
 * and spread semantics ensure inherited setters never run. Schema construction
 * and encoding in the journal validate the patch and create its class instance.
 * The transient record does not retain the base's prototype. Own schema-class
 * markers retain its provenance until the patch encoder removes that metadata.
 *
 * @category combinators
 */
export const shallowMerge: {
  /**
   * Data-first: the value and every argument in one call.
   *
   * **Example** (Retain untouched fields)
   *
   * ```ts
   * import { shallowMerge } from "./merge.ts";
   * shallowMerge({count:1,label:"a"},{count:2}) // => {count:2,label:"a"}
   * ```
   */
  (base: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown>
  /**
   * Data-last: the arguments first, giving a function of the value, for a pipe.
   *
   * **Example** (Retain untouched fields, data-last)
   *
   * ```ts
   * import { shallowMerge } from "./merge.ts";
   * import { pipe } from "effect/Function";
   *
   * pipe({ count: 1, label: "a" }, shallowMerge({ count: 2 })) // => { count: 2, label: "a" }
   * ```
   */
  (patch: Record<string, unknown>): (base: Record<string, unknown>) => Record<string, unknown>
} = dual(2, (base: Record<string, unknown>, patch: Record<string, unknown>): Record<string, unknown> => ({
  ...safeFields(base),
  ...safeFields(patch),
  ...inheritedClassMarkerNames(base)
}))

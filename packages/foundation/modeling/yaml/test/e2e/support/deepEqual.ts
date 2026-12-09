import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

/** Whether two parsed values are equal, element by element and key by key, with `NaN` equal to itself. */
export const deepEqualWithNaN: {
  (a: unknown, b: unknown): boolean
  (b: unknown): (a: unknown) => boolean
} = dual(2, (a: unknown, b: unknown): boolean => Object.is(a, b) || sameShape(a, b))

const sameShape: {
  (a: unknown, b: unknown): boolean
  (b: unknown): (a: unknown) => boolean
} = dual(2, (a: unknown, b: unknown): boolean =>
  A.isArray(a) || A.isArray(b) ? arraysMatch(a, b) : recordsMatch(a, b)
)

const arraysMatch: {
  (a: unknown, b: unknown): boolean
  (b: unknown): (a: unknown) => boolean
} = dual(2, (a: unknown, b: unknown): boolean => A.isArray(a) && A.isArray(b) && arraysEqual(a, b))

const recordsMatch: {
  (a: unknown, b: unknown): boolean
  (b: unknown): (a: unknown) => boolean
} = dual(2, (a: unknown, b: unknown): boolean => P.isObject(a) && P.isObject(b) && recordsEqual(a, b))

const arraysEqual: {
  (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>): boolean
  (b: ReadonlyArray<unknown>): (a: ReadonlyArray<unknown>) => boolean
} = dual(
  2,
  (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>): boolean =>
    a.length === b.length && A.every(a, (v, i) => deepEqualWithNaN(v, b[i]))
)

const recordsEqual: {
  (a: { readonly [x: PropertyKey]: unknown }, b: { readonly [x: PropertyKey]: unknown }): boolean
  (b: { readonly [x: PropertyKey]: unknown }): (a: { readonly [x: PropertyKey]: unknown }) => boolean
} = dual(2, (a: { readonly [x: PropertyKey]: unknown }, b: { readonly [x: PropertyKey]: unknown }): boolean => {
  const keysA = R.keys(a)
  return keysA.length === R.keys(b).length && A.every(keysA, (k) => deepEqualWithNaN(a[k], b[k]))
})

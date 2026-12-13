/**
 * Shared wire-codec helpers for open JSON objects carrying a `rest` catch-all field.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { UnknownValue } from "@beep/schema/Wire"
import { defect } from "@beep/utils/Defect"

const RawJson = S.Record(S.String, S.Unknown)

/**
 * The keys of a raw wire object outside a documented key set: what a field model's `rest` catch-all holds.
 *
 * @category getters
 */
export const restOf: {
  /**
   * Data-first: extract the unknown keys of `wire` outside `known`.
   *
   * **Example** (Split the unknown keys off a person object)
   *
   * ```ts
   * import * as HashSet from "effect/HashSet"
   * import { restOf } from "./wire.ts"
   *
   * restOf({ name: "Ann", twitter: "@ann" }, HashSet.make("name", "email", "url")) // => { twitter: "@ann" }
   * ```
   */
  (wire: { readonly [k: string]: unknown }, known: HashSet.HashSet<string>): Readonly<Record<string, unknown>>
  /**
   * Data-last: fix the documented key set and extract unknown keys from a wire object.
   *
   * **Example** (Extract unknown keys in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as HashSet from "effect/HashSet"
   * import { restOf } from "./wire.ts"
   *
   * pipe({ name: "Ann", twitter: "@ann" }, restOf(HashSet.make("name", "email", "url"))) // => { twitter: "@ann" }
   * ```
   */
  (known: HashSet.HashSet<string>): (wire: { readonly [k: string]: unknown }) => Readonly<Record<string, unknown>>
} = dual(
  2,
  (wire: { readonly [k: string]: unknown }, known: HashSet.HashSet<string>): Readonly<Record<string, unknown>> =>
    R.fromEntries(A.filter(R.toEntries(wire), ([key]) => !HashSet.has(known, key)))
)

/**
 * Build the open-JSON to class wire codec for a `Schema.Class` carrying a `rest` catch-all field.
 *
 * **Details**
 *
 * Generic over the class so `Package` and its `.extend()`ed subclasses share the one implementation and cannot drift.
 * Unknown keys are stored as own data properties so keys such as `__proto__` round-trip safely.
 *
 * **Example** (Flatten custom class metadata)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { makeWire } from "./wire.ts"
 *
 * class Manifest extends S.Class<Manifest, { readonly brand: unique symbol }>("Manifest")({
 *   name: S.String,
 *   rest: S.Record(S.String, S.Unknown)
 * }) {}
 *
 * const wire = makeWire(Manifest)
 * void wire
 * ```
 *
 * @category constructors
 */
export const makeWire = <Self, RD = never, RE = never>(
  Class: S.Codec<Self, unknown, RD, RE> & { readonly fields: Readonly<Record<string, unknown>> }
): S.Codec<Self, { readonly [k: string]: unknown }, RD, RE> => {
  const knownKeys = HashSet.fromIterable(A.filter(R.keys(Class.fields), (k) => k !== "rest"))
  return RawJson.pipe(
    S.decode(
      SchemaTransformation.transform({
        decode: (raw: { readonly [k: string]: unknown }): Readonly<Record<string, unknown>> => {
          const known = R.fromEntries(A.filter(R.toEntries(raw), ([key]) => HashSet.has(knownKeys, key)))
          const rest = restOf(raw, knownKeys)
          return { ...known, rest }
        },
        encode: (
          encoded: Readonly<Record<string, unknown>> & { readonly rest?: Readonly<Record<string, unknown>> }
        ): Readonly<Record<string, unknown>> => {
          const { rest, ...known } = encoded
          return { ...rest, ...known }
        }
      })
    ),
    S.decodeTo(Class)
  )
}

const restJsonOf = (value: unknown): string =>
  Result.match(UnknownValue.FromJson.encodeResult(P.isNullish(value) ? {} : value), {
    onSuccess: (json) => json,
    onFailure: defect
  })

/**
 * Whether two `rest` records have the same JSON spelling.
 *
 * **Details**
 *
 * Compares the JSON spelling, key order included, rather than structural equality: a remembered wire object is
 * replayed only while its rest still has the same wire form. A nullish rest compares as `{}`.
 *
 * @category predicates
 */
export const sameRest: {
  /**
   * Data-first: compare two `rest` records by their JSON spelling.
   *
   * **Example** (Compare rest records by spelling)
   *
   * ```ts
   * import { sameRest } from "./wire.ts"
   *
   * sameRest({ a: 1, b: 2 }, { a: 1, b: 2 }) // => true
   * sameRest({ a: 1, b: 2 }, { b: 2, a: 1 }) // => false
   * sameRest(undefined, {}) // => true
   * ```
   */
  (a: unknown, b: unknown): boolean
  /**
   * Data-last: fix the right-hand `rest` record and compare a left-hand record against it.
   *
   * **Example** (Compare rest records in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { sameRest } from "./wire.ts"
   *
   * pipe({ a: 1, b: 2 }, sameRest({ a: 1, b: 2 })) // => true
   * ```
   */
  (b: unknown): (a: unknown) => boolean
} = dual(2, (a: unknown, b: unknown): boolean => restJsonOf(a) === restJsonOf(b))

/**
 * Companion statics (`is`, `decodeEffect`, `encodeEffect`, `equivalence`) for a value schema.
 *
 * **Example** (Attach value statics to a schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { withStatics } from "@beep/schema/SchemaUtils"
 * import { fieldValueStatics } from "./wire.ts"
 *
 * const Tag = S.String.pipe(withStatics(fieldValueStatics))
 * Tag.is("ok") // => true
 * ```
 *
 * @category constructors
 */
export const fieldValueStatics = <Schema extends S.Top>(schema: Schema) => ({
  is: S.is(schema),
  decodeEffect: S.decodeEffect(schema),
  encodeEffect: S.encodeEffect(schema),
  equivalence: S.toEquivalence(schema)
})

/**
 * Companion statics for a map field schema, adding `decodeUnknownEffect` alongside {@link fieldValueStatics}.
 *
 * **Example** (Attach map-field statics to a record schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { withStatics } from "@beep/schema/SchemaUtils"
 * import { mapFieldStatics } from "./wire.ts"
 *
 * const Dict = S.Record(S.String, S.String).pipe(withStatics(mapFieldStatics))
 * Dict.is({ a: "1" }) // => true
 * ```
 *
 * @category constructors
 */
export const mapFieldStatics = <Schema extends S.Top>(schema: Schema) => ({
  ...fieldValueStatics(schema),
  decodeUnknownEffect: S.decodeUnknownEffect(schema)
})

/**
 * Companion statics (`decodeEffect`, `decodeUnknownEffect`, `encodeEffect`, `encodeUnknownEffect`, `equivalence`) for
 * a wire codec schema.
 *
 * **Example** (Attach wire-codec statics to a schema)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { withStatics } from "@beep/schema/SchemaUtils"
 * import { wireCodecStatics } from "./wire.ts"
 *
 * const Wire = S.String.pipe(withStatics(wireCodecStatics))
 * void Wire.decodeUnknownEffect("ok")
 * ```
 *
 * @category constructors
 */
export const wireCodecStatics = <Schema extends S.Top>(schema: Schema) => ({
  decodeEffect: S.decodeEffect(schema),
  decodeUnknownEffect: S.decodeUnknownEffect(schema),
  encodeEffect: S.encodeEffect(schema),
  encodeUnknownEffect: S.encodeUnknownEffect(schema),
  equivalence: S.toEquivalence(schema)
})

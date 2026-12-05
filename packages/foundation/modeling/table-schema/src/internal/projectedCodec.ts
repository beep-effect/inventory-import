/**
 * Building blocks shared by the projections that turn a type descriptor known only at runtime into a codec.
 *
 * **Details**
 *
 * Property types, action parameter types, query data types and agent
 * parameter types each project to a codec of their values. The projections
 * differ in their universes and agree on how a set, a struct and a record of
 * named arguments are built; those three constructions live here. Their static
 * types are loose (`unknown`) because the descriptor they are built from is
 * data.
 *
 * @packageDocumentation
 * @since 0.0.0
 */
import * as A from "effect/Array"
import * as R from "effect/Record"
import * as S from "effect/Schema"

/**
 * The codec of a struct with the given named fields, or of a record with no keys when there are none.
 *
 * **Details**
 *
 * A struct schema with no fields accepts any non-null value, so a field-less
 * struct type projects to "a record with no keys" instead.
 *
 * **Example** (Refuse a key on a field-less struct)
 *
 * ```ts import.meta.vitest name="Refuse a key on a field-less struct"
 * import * as S from "effect/Schema"
 * import { structCodec } from "./projectedCodec.ts"
 *
 * const empty = S.is(structCodec([]))
 * const named = S.is(structCodec([["city", S.String]]))
 * const verdicts = [empty({}), empty({ city: "NYC" }), named({ city: "NYC" }), named({})]
 * verdicts // => [true, false, true, false]
 * ```
 *
 * @param fields - The fields as name and codec pairs, in declaration order.
 * @returns A codec of the struct value.
 * @category codecs
 * @since 0.0.0
 */
export const structCodec = (
  fields: ReadonlyArray<readonly [name: string, codec: S.Codec<unknown, unknown>]>
): S.Codec<unknown, unknown> =>
  A.match(fields, {
    onEmpty: () => S.Record(S.String, S.Never),
    onNonEmpty: (declared) => S.Struct(R.fromEntries(declared))
  })

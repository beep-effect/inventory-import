/**
 * A value that may be absent, as the contract writes it: `null` on the wire and in a stored row, an `Option` in code,
 * with the key's sentence on both sides.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

/** Key annotations with a description for the encoded side. */
type DescribedKey = S.Annotations.Key<never> & { readonly description: string }

/**
 * `S.OptionFromNullOr` for a struct field, with the field's description, last in the field's pipe. Use it where a field is described:
 * a key annotation put on `S.OptionFromNullOr` itself reaches the decoder (a missing key is said in its words) but
 * not the generated OpenAPI document, whose property is the wire side; this puts the same words on both.
 *
 * It takes a key's annotations, a description required: the whole object is put on the field, last, so a mark spread
 * into it (`...noTerm("deferred", "party")`) is where a reader of key annotations finds it; only the description is
 * copied to the wire side. `Key<never>` accepts any key annotation but `default` and `examples`, which would have to
 * be values of the field's decoded type.
 *
 * **Example** (A person's email, absent for a member with no account)
 *
 * ```ts
 * import { nullAsNone } from "@beep/schema/Wire"
 * import * as S from "effect/Schema"
 * const Person = S.Struct({
 *   email: S.String.pipe(nullAsNone({ description: "The email of the person's account; null for none" }))
 * })
 * ```
 *
 * @category combinators
 */
export const nullAsNone: {
  (key: DescribedKey): <Value extends S.Top>(schema: Value) => S.OptionFromNullOr<Value>
  <Value extends S.Top>(schema: Value, key: DescribedKey): S.OptionFromNullOr<Value>
} = dual(2, <Value extends S.Top>(schema: Value, key: DescribedKey): S.OptionFromNullOr<Value> =>
  S.OptionFromNullOr(schema).pipe(S.flip, S.annotateKey({ description: key.description }), S.flip, S.annotateKey(key))
)

/**
 * `S.OptionFromOptionalKey` for a struct field, with the field's description, last in the field's pipe: a key the
 * wire leaves out is `None` in code. As with `nullAsNone`, the sentence is put on both sides, so the OpenAPI document
 * says it, also for a schema that transforms its input (a number read from text, an instant from ISO text).
 *
 * **Example** (Which of a row's items this is, left out for a row that is one item)
 *
 * ```ts
 * import { absentAsNone } from "@beep/schema/Wire"
 * import * as S from "effect/Schema"
 * const Row = S.Struct({ part: S.Int.pipe(absentAsNone({ description: "Which of its row's items this is" })) })
 * ```
 *
 * @category combinators
 */
export const absentAsNone: {
  (key: { readonly description: string }): <Value extends S.Top>(schema: Value) => S.OptionFromOptionalKey<Value>
  <Value extends S.Top>(schema: Value, key: { readonly description: string }): S.OptionFromOptionalKey<Value>
} = dual(
  2,
  <Value extends S.Top>(schema: Value, key: { readonly description: string }): S.OptionFromOptionalKey<Value> =>
    // The wire's key is the flipped schema's decoded key: annotating it there keeps the description on the encoded
    // side even when `schema` itself transforms, where annotating the optional key before `decodeTo` loses it.
    S.OptionFromOptionalKey(schema).pipe(
      S.flip,
      S.annotateKey({ description: key.description }),
      S.flip,
      S.annotateKey(key)
    )
)

/** A schema a key that may be left out can carry: no default of its own, and no service to decode or encode it. */
type LeftOutField = S.Top &
  S.WithoutConstructorDefault & { readonly DecodingServices: never; readonly EncodingServices: never }

/** The schema `emptyWhenLeftOut` makes of a key's schema. */
type LeftOut<Value extends LeftOutField> = S.withConstructorDefault<S.decodeTo<S.toType<Value>, S.optionalKey<Value>>>

/** What a key left out stands for, and how to tell that value when encoding. */
type Emptiness<Decoded> = { readonly empty: Decoded; readonly isEmpty: (value: Decoded) => boolean }

/**
 * A key the wire and the store leave out while it holds its empty value, and that code always has: decoding a missing
 * key gives `empty`, `make` starts there, and encoding leaves the key out again when the value `isEmpty`, so a
 * record written before the key was always there still reads, and one written now looks the same. Use it where
 * "left out" and "empty" mean one thing (no field accepted, no value typed); never where absence says something of
 * its own, which is an `Option` (`absentAsNone`).
 *
 * **Example** (The fields a person accepted, left out of a stored decision while there are none)
 *
 * ```ts
 * import { emptyWhenLeftOut } from "@beep/schema/Wire"
 * import * as A from "effect/Array"
 * import * as S from "effect/Schema"
 * const Flags = S.Struct({
 *   accepted: emptyWhenLeftOut(S.Array(S.String), { empty: [], isEmpty: A.isReadonlyArrayEmpty })
 * })
 * // decoding {} gives { accepted: [] }; encoding { accepted: [] } gives {}
 * ```
 *
 * @category combinators
 */
export const emptyWhenLeftOut: {
  <Value extends LeftOutField>(options: Emptiness<Value["Type"]>): (schema: Value) => LeftOut<Value>
  <Value extends LeftOutField>(schema: Value, options: Emptiness<Value["Type"]>): LeftOut<Value>
} = dual(2, <Value extends LeftOutField>(schema: Value, options: Emptiness<Value["Type"]>): LeftOut<Value> => {
  const decoded = S.optionalKey(schema).pipe(
    S.decodeTo(S.toType(schema), {
      decode: SchemaGetter.withDefault(Effect.succeed(options.empty)),
      encode: SchemaGetter.transformOptional(O.filter((value: Value["Type"]) => !options.isEmpty(value)))
    })
  )
  return S.withConstructorDefault<typeof decoded>(Effect.succeed(options.empty))(decoded)
})

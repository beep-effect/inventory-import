/**
 * A value that may be absent, as the contract writes it: `null` on the wire and in a stored row (or an empty text where
 * a format has no `null`), an `Option` in code, with the key's sentence on both sides.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import { withStatics } from "./SchemaUtils/withStatics.ts"
import { $I } from "./internal/identity.ts"

/** Key annotations with a description for the encoded side. */
type DescribedKey = S.Annotations.Key<never> & { readonly description: string }

/**
 * `S.OptionFromNullOr` for a struct field, with the field's description, last in the field's pipe. Use it where a field is described:
 * a key annotation put on `S.OptionFromNullOr` itself reaches the decoder (a missing key is said in its words) but
 * not the generated OpenAPI document, whose property is the wire side; this puts the same words on both.
 *
 * It takes a key's annotations, a description required: the whole object is put on the field, last, so a mark spread
 * into it (`...noTerm("Deferred", "party")`) is where a reader of key annotations finds it; only the description is
 * copied to the wire side. `Key<never>` accepts any key annotation but `default` and `examples`, which would have to
 * be values of the field's decoded type.
 *
 * **Example** (A person's email, absent for a member with no account)
 *
 * ```ts broken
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

/** A schema whose encoded side is text, with no service to decode or encode it: what `emptyAsNone` reads. */
type TextField = S.Top & {
  readonly Encoded: string
  readonly DecodingServices: never
  readonly EncodingServices: never
}

/** The schema `emptyAsNone` makes of a text field's schema. */
type EmptyAsNone<Value extends TextField> = S.decodeTo<S.OptionFromNullOr<Value>, S.String>

/**
 * An empty text as `None`, for a struct field, with the field's description, last in the field's pipe: `""` on the
 * wire, in a stored column or in a header is `None` in code, and any other text is `Some` of what the field's schema
 * reads. Encoding writes `None` back as `""`. Use it where a format has no `null` and writes absence as an empty text;
 * where it has `null`, use `nullAsNone`. As with `nullAsNone`, the sentence is put on both sides.
 *
 * **Example** (The member a page acts for, empty for none)
 *
 * ```ts broken
 * import { emptyAsNone } from "@beep/schema/Wire"
 * import * as S from "effect/Schema"
 * const Page = S.Struct({
 *   member: S.NonEmptyString.pipe(emptyAsNone({ description: "The member the page acts for; empty for none" }))
 * })
 * // decoding { member: "" } gives { member: None }; encoding { member: Some("m-1") } gives { member: "m-1" }
 * ```
 *
 * @category combinators
 */
export const emptyAsNone: {
  (key: DescribedKey): <Value extends TextField>(schema: Value) => EmptyAsNone<Value>
  <Value extends TextField>(schema: Value, key: DescribedKey): EmptyAsNone<Value>
} = dual(2, <Value extends TextField>(schema: Value, key: DescribedKey): EmptyAsNone<Value> =>
  S.String.pipe(
    S.decodeTo(
      S.OptionFromNullOr(schema),
      SchemaTransformation.transform({
        decode: (text: string): string | null => (Str.isEmpty(text) ? null : text),
        encode: (text: string | null): string => text ?? ""
      })
    ),
    S.flip,
    S.annotateKey({ description: key.description }),
    S.flip,
    S.annotateKey(key)
  )
)

/**
 * `S.OptionFromOptionalKey` for a struct field, with the field's description, last in the field's pipe: a key the
 * wire leaves out is `None` in code. As with `nullAsNone`, the sentence is put on both sides, so the OpenAPI document
 * says it, also for a schema that transforms its input (a number read from text, an instant from ISO text).
 *
 * **Example** (Which of a row's items this is, left out for a row that is one item)
 *
 * ```ts broken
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
 * ```ts broken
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

/**
 * Unclassified boundary data and its JSON text representation. Reading text validates JSON syntax and leaves
 * the decoded value unknown for the caller's domain schema. Encoding retains Effect's JSON failure channel.
 *
 * @category schemas
 */
export const UnknownValue = S.Unknown.pipe(
  $I.annotate("UnknownValue", { description: "A value awaiting domain validation" }),
  withStatics((value) => ({
    FromJson: S.fromJsonString(value).pipe(
      withStatics((schema) => ({
        decodeEffect: S.decodeEffect(schema),
        decodeOption: S.decodeOption(schema),
        decodeUnknownEffect: S.decodeUnknownEffect(schema),
        decodeUnknownOption: S.decodeUnknownOption(schema),
        decodeUnknownResult: S.decodeUnknownResult(schema),
        encodeEffect: S.encodeEffect(schema),
        encodeOption: S.encodeOption(schema),
        encodeResult: S.encodeResult(schema),
        encodeUnknownEffect: S.encodeUnknownEffect(schema),
        encodeUnknownOption: S.encodeUnknownOption(schema),
        encodeUnknownResult: S.encodeUnknownResult(schema)
      }))
    )
  }))
)

/** The unclassified value before its domain validation. */
export type UnknownValue = typeof UnknownValue.Type

/** The encoded side before a wire representation is selected. */
export declare namespace UnknownValue {
  export type Encoded = unknown
}

/**
 * A JSON value and its text representation. The value check requires finite numbers even when parsing
 * the text alone succeeds.
 *
 * @category schemas
 */
export const JsonValue = S.Json.pipe(
  $I.annotate("JsonValue", { description: "A JSON value whose numbers are finite" }),
  withStatics((value) => ({
    FromJson: S.fromJsonString(value).pipe(
      withStatics((schema) => ({
        decodeOption: S.decodeOption(schema),
        encodeEffect: S.encodeEffect(schema),
        encodeResult: S.encodeResult(schema)
      }))
    )
  }))
)

/** The value admitted by JSON. */
export type JsonValue = typeof JsonValue.Type

/** The JSON value on its encoded side. */
export declare namespace JsonValue {
  /**
   * The JSON value before it is written as text.
   *
   * @category models
   */
  export type Encoded = S.Json
}

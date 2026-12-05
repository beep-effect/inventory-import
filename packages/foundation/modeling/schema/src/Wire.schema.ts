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
 * **Details**
 *
 * It takes a key's annotations, a description required: the whole object is put on the field, last, so a mark spread
 * into it (`...noTerm("Deferred", "party")`) is where a reader of key annotations finds it; only the description is
 * copied to the wire side. `Key<never>` accepts any key annotation but `default` and `examples`, which would have to
 * be values of the field's decoded type.
 *
 * @category combinators
 */
export const nullAsNone: {
  /**
   * Data-last. Attach the field description before piping in its schema.
   *
   * **Example** (A person's email, absent for a member with no account)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { nullAsNone } from "@beep/schema/Wire"
   * import * as S from "effect/Schema"
   * const Person = S.Struct({
   *   email: S.String.pipe(nullAsNone({ description: "The email of the person's account; null for none" }))
   * })
   * const decoded = await Effect.runPromise(S.decodeEffect(Person)({ email: null }))
   * decoded.email // => O.none()
   * ```
   */
  (key: DescribedKey): <Value extends S.Top>(schema: Value) => S.OptionFromNullOr<Value>
  /**
   * Data-first. Supply the schema and description together.
   *
   * **Example** (Write an absent note as null)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   *
   * import { nullAsNone } from "@beep/schema/Wire"
   *
   *
   * const Note = S.Struct({ note: nullAsNone(S.String, { description: "The optional note" }) })
   *
   * const encoded = await Effect.runPromise(S.encodeEffect(Note)({ note: O.none() }))
   * encoded
   * // => { note: null }
   * ```
   */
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
 * @category combinators
 */
export const emptyAsNone: {
  /**
   * Data-last. Apply the field description inside the schema's pipe.
   *
   * **Example** (The member a page acts for, empty for none)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { emptyAsNone } from "@beep/schema/Wire"
   * import * as S from "effect/Schema"
   * const Page = S.Struct({
   *   member: S.NonEmptyString.pipe(emptyAsNone({ description: "The member the page acts for; empty for none" }))
   * })
   * const decoded = await Effect.runPromise(S.decodeEffect(Page)({ member: "" }))
   * decoded.member // => O.none()
   * const encoded2 = await Effect.runPromise(S.encodeEffect(Page)({ member: O.some("m-1") }))
   * encoded2.member // => "m-1"
   * ```
   */
  (key: DescribedKey): <Value extends TextField>(schema: Value) => EmptyAsNone<Value>
  /**
   * Data-first. Build the optional field from its schema and description.
   *
   * **Example** (Write an unset preference as empty text)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   *
   * import { emptyAsNone } from "@beep/schema/Wire"
   *
   *
   * const Page = S.Struct({ theme: emptyAsNone(S.NonEmptyString, { description: "The saved theme" }) })
   *
   * const encoded = await Effect.runPromise(S.encodeEffect(Page)({ theme: O.none() }))
   * encoded
   * // => { theme: "" }
   * ```
   */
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
 * decision: 2026-12-01-the-published-api-document-applies-all-fourteen-fixes
 *
 * @category combinators
 */
export const absentAsNone: {
  /**
   * Data-last. Add the field's description in a pipe.
   *
   * **Example** (Which of a row's items this is, left out for a row that is one item)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { absentAsNone } from "@beep/schema/Wire"
   * import * as S from "effect/Schema"
   * const Row = S.Struct({ part: S.Int.pipe(absentAsNone({ description: "Which of its row's items this is" })) })
   * const decoded = await Effect.runPromise(S.decodeEffect(Row)({}))
   * decoded.part // => O.none()
   * ```
   */
  (key: { readonly description: string }): <Value extends S.Top>(schema: Value) => S.OptionFromOptionalKey<Value>
  /**
   * Data-first. Pass the schema followed by the field description.
   *
   * **Example** (Leave an absent count out and write a present count as digits)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as S from "effect/Schema"
   *
   * import { absentAsNone } from "@beep/schema/Wire"
   *
   *
   * const Row = S.Struct({ count: absentAsNone(S.FiniteFromString, { description: "The number counted" }) })
   *
   * const encoded = await Effect.runPromise(S.encodeEffect(Row)({ count: O.none() }))
   * encoded
   * // => {}
   * const encoded2 = await Effect.runPromise(S.encodeEffect(Row)({ count: O.some(12) }))
   * encoded2
   * // => { count: "12" }
   * ```
   */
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
 * @category combinators
 */
export const emptyWhenLeftOut: {
  /**
   * Data-last. Choose the empty value and test before applying the schema.
   *
   * **Example** (Keep an older record readable when the list is missing)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as A from "effect/Array"
   * import * as S from "effect/Schema"
   *
   * import { emptyWhenLeftOut } from "@beep/schema/Wire"
   *
   *
   * const Labels = S.Array(S.String)
   * const Record = S.Struct({
   *   labels: Labels.pipe(emptyWhenLeftOut<typeof Labels>({ empty: [], isEmpty: A.isReadonlyArrayEmpty }))
   * })
   *
   * const decoded = await Effect.runPromise(S.decodeEffect(Record)({}))
   * decoded.labels
   * // => []
   * const encoded2 = await Effect.runPromise(S.encodeEffect(Record)({ labels: ["reviewed"] }))
   * encoded2
   * // => { labels: ["reviewed"] }
   * ```
   */
  <Value extends LeftOutField>(options: Emptiness<Value["Type"]>): (schema: Value) => LeftOut<Value>
  /**
   * Data-first. Supply the schema and its definition of empty at once.
   *
   * **Example** (The fields a person accepted, left out of a stored decision while there are none)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { emptyWhenLeftOut } from "@beep/schema/Wire"
   * import * as A from "effect/Array"
   * import * as S from "effect/Schema"
   * const Names = S.Array(S.String)
   * const Flags = S.Struct({
   *   accepted: emptyWhenLeftOut(Names, { empty: [], isEmpty: A.isReadonlyArrayEmpty })
   * })
   * const decoded = await Effect.runPromise(S.decodeEffect(Flags)({}))
   * decoded.accepted // => []
   * const encoded2 = await Effect.runPromise(S.encodeEffect(Flags)({ accepted: [] }))
   * encoded2 // => {}
   * ```
   */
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
 * The four codec statics a schema of the wire carries: decode and encode, each as an `Effect` and as an `Option`.
 *
 * **When to use**
 *
 * Handed to `withStatics`, last in a schema's pipe, so callers decode and encode through the schema itself.
 *
 * **Example** (A count's text with its codecs)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as S from "effect/Schema"
 * import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
 * import { codecStatics } from "@beep/schema/Wire"
 *
 * const Count = S.FiniteFromString.pipe(withStatics(codecStatics))
 *
 * Count.decodeOption("3")
 * // => O.some(3)
 * ```
 *
 * @category constructors
 */
export const codecStatics = <Schema extends S.Codec<unknown, unknown>>(schema: Schema) => ({
  decodeEffect: S.decodeEffect(schema),
  decodeOption: S.decodeOption(schema),
  encodeEffect: S.encodeEffect(schema),
  encodeOption: S.encodeOption(schema)
})

/**
 * The JSON text view a stored value carries: `FromJson`, the schema read from and written to JSON text, with its
 * `encodeEffect`.
 *
 * **When to use**
 *
 * Handed to `withStatics`, last in the pipe of a value a row or a browser keeps as JSON text.
 *
 * **Example** (A stored list written as JSON text)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
 * import { jsonTextStatics } from "@beep/schema/Wire"
 *
 * const Names = S.Array(S.String).pipe(withStatics(jsonTextStatics))
 *
 * Effect.runSync(Names.FromJson.encodeEffect(["bolt", "nut"]))
 * // => '["bolt","nut"]'
 * ```
 *
 * @category constructors
 */
export const jsonTextStatics = <Schema extends S.Codec<unknown, unknown>>(schema: Schema) => ({
  FromJson: S.fromJsonString(schema).pipe(withStatics((wire) => ({ encodeEffect: S.encodeEffect(wire) })))
})

/**
 * A value awaiting domain validation
 *
 * **Details**
 *
 * The value and its encoded side are unknown. Its FromJson view reads or writes
 * JSON text when the caller has yet to choose the payload's domain schema.
 *
 * @category models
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

export type UnknownValue = typeof UnknownValue.Type

export declare namespace UnknownValue {
  /**
   * The input before the caller chooses its wire representation.
   *
   * @category models
   */
  export type Encoded = unknown
}

/**
 * A JSON value whose numbers are finite
 *
 * **Details**
 *
 * The encoded value obeys the same constraint. Its FromJson view also validates
 * the parsed value, including a number that overflows while reading JSON text.
 *
 * @category models
 */
export const JsonValue = S.Json.pipe(
  $I.annotate("JsonValue", { description: "A JSON value whose numbers are finite" }),
  withStatics((value) => ({
    FromJson: S.fromJsonString(value).pipe(
      withStatics((schema) => ({
        decodeOption: S.decodeOption(schema),
        decodeResult: S.decodeResult(schema),
        encodeEffect: S.encodeEffect(schema),
        encodeResult: S.encodeResult(schema)
      }))
    )
  }))
)

export type JsonValue = typeof JsonValue.Type

export declare namespace JsonValue {
  /**
   * The JSON value before it is written as text.
   *
   * @category models
   */
  export type Encoded = S.Json
}

/**
 * A union's tag that still reads the spelling an older writer stored: decoding takes `current` or `legacy` and gives
 * `current`, and encoding writes `current`.
 *
 * **When to use**
 *
 * A stored or sent record whose discriminator was renamed (`"inForce"` to `"InForce"`), when records written before
 * the rename must keep reading.
 *
 * **Example** (Read a tag an older snapshot spelled in lower case)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * import { tagOrLegacy } from "@beep/schema/Wire"
 *
 * const Held = S.Struct({ kind: tagOrLegacy({ current: "Refused", legacy: "refused" }) })
 *
 * const read = await Effect.runPromise(S.decodeEffect(Held)({ kind: "refused" }))
 * read.kind // => "Refused"
 * const written = await Effect.runPromise(S.encodeEffect(Held)({ kind: "Refused" }))
 * written.kind // => "Refused"
 * ```
 *
 * @category combinators
 */
export const tagOrLegacy = <const Current extends string, const Legacy extends string>({
  current,
  legacy
}: {
  readonly current: Current
  readonly legacy: Legacy
}) =>
  // literal-case: the reader accepts the discriminator an older writer stored
  S.Union([S.Literal(current), S.Literal(legacy)]).pipe(
    S.decodeTo(
      S.tag(current),
      SchemaTransformation.transform({
        decode: (_input: Current | Legacy) => current,
        encode: (_value: Current): Current | Legacy => current
      })
    )
  )

/**
 * A schema with its JSON text as `FromJson`: the codec a command decodes a file or a tool's JSON output with, or
 * encodes for one, ready to run.
 *
 * **Details**
 *
 * `FromJson` carries `decodeEffect`, `decodeUnknownEffect`, `encodeEffect` and `encodeResult` of that codec. A schema
 * that needs a service to encode is refused by the type, since `encodeResult` runs without one.
 *
 * **Example** (Reading a rules file by name)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * import { withJsonText } from "@beep/schema/Wire"
 *
 * const Rules = S.Record(S.String, S.Finite).pipe(withJsonText)
 *
 * const rules = await Effect.runPromise(Rules.FromJson.decodeEffect('{"react":1}'))
 * rules["react"] // => 1
 * ```
 *
 * @category combinators
 */
export const withJsonText = <Schema extends S.Top & { readonly EncodingServices: never }>(schema: Schema) =>
  schema.pipe(
    withStatics((self) => ({
      FromJson: S.fromJsonString(self).pipe(
        withStatics((codec) => ({
          decodeEffect: S.decodeEffect(codec),
          decodeUnknownEffect: S.decodeUnknownEffect(codec),
          encodeEffect: S.encodeEffect(codec),
          encodeResult: S.encodeResult(codec)
        }))
      )
    }))
  )

/**
 * A list of `item`, with the list's JSON text as `FromJson`: the codec a command decodes a tool's JSON output with, or
 * encodes a list for a file with, ready to run.
 *
 * **Details**
 *
 * `FromJson` carries `decodeEffect`, `decodeUnknownEffect`, `encodeEffect` and `encodeResult` of that codec, so a
 * caller reads `Item.Collection.FromJson.decodeEffect(text)` without building the codec again. An item that needs a
 * service to encode is refused by the type, since `encodeResult` runs without one.
 *
 * **Example** (Reading the runs a tool printed)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * import { jsonCollection } from "@beep/schema/Wire"
 *
 * const Run = S.Struct({ headSha: S.String })
 * const Runs = jsonCollection(Run)
 *
 * const runs = await Effect.runPromise(Runs.FromJson.decodeEffect('[{"headSha":"abc"}]'))
 * runs[0]?.headSha // => "abc"
 * ```
 *
 * @category constructors
 */
export const jsonCollection = <Item extends S.Top & { readonly EncodingServices: never }>(item: Item) =>
  S.Array(item).pipe(withJsonText)

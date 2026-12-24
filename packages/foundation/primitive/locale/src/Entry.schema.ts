/**
 * One translated entry of a catalog: its MessageFormat 2 text, the hash of the English it was made from, how it was
 * made and whether a person has reviewed it.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"
import { parseMessage, validate } from "messageformat"

import { CalendarDay } from "@beep/schema/LocalDate"

import { $I } from "./internal/identity.ts"

/** Whether a text parses and validates as MessageFormat 2; the library throws on either failure. */
const readable = (text: string): boolean =>
  O.isSome(O.liftThrowable((source: string) => validate(parseMessage(source)))(text))

/**
 * A message in Unicode MessageFormat 2 that parses and validates
 *
 * @see {@link MessageText.Encoded} for the message text supplied as a string
 * @category models
 */
export const MessageText = S.String.check(S.makeFilter(readable, { expected: "MessageFormat 2 text" })).pipe(
  S.brand("MessageText"),
  $I.annotate("MessageText", { description: "A message in Unicode MessageFormat 2 that parses and validates" })
)
export type MessageText = typeof MessageText.Type
export declare namespace MessageText {
  /**
   * A MessageFormat 2 message as it is stored in a catalog.
   *
   * @see {@link MessageText} for the schema that checks the message text supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The SHA-256, in lower-case hex, of the NFC English an entry was made from
 *
 * @see {@link SourceHash.Encoded} for the source hash supplied as a string
 * @category models
 */
export const SourceHash = S.String.check(S.isPattern(/^[0-9a-f]{64}$/)).pipe(
  S.brand("SourceHash"),
  $I.annotate("SourceHash", {
    description: "The SHA-256, in lower-case hex, of the NFC English an entry was made from"
  })
)
export type SourceHash = typeof SourceHash.Type
export declare namespace SourceHash {
  /**
   * The lowercase hexadecimal digest of the English source message.
   *
   * @see {@link SourceHash} for the schema that checks the source hash supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The hash of an English text, so a translation made from an older English can be found.
 *
 * **Details**
 *
 * The text is put in Unicode's composed form first, so a composed and a decomposed "é" hash the same. The hash is
 * synchronous and pure JavaScript: it runs in the browser, the Worker and Bun alike.
 *
 * @category converting
 */
export const sourceHashOf = (english: string): SourceHash =>
  SourceHash.make(bytesToHex(sha256(utf8ToBytes(Str.normalize("NFC")(english)))))

const fromDayText = (day: string): DateTime.Utc => DateTime.makeUnsafe(`${day}T00:00:00.000Z`)
// The day an instant at midnight UTC falls on, made through `CalendarDay`, so the written day carries its brand.
const dayTextOf = SchemaGetter.transformEffect((at: DateTime.Utc) =>
  at.pipe(DateTime.formatIsoDateUtc, (day) => CalendarDay.makeEffect(day))
)
const utcDay = S.DateTimeUtc.check(
  S.makeFilter(
    (at) =>
      DateTime.Equivalence(at, DateTime.startOf(at, "day")) && at.pipe(DateTime.formatIsoDateUtc, S.is(CalendarDay)),
    { expected: "midnight UTC on a calendar day from year 1 to 9999" }
  )
).annotate({
  toCodecArbitrary: () =>
    S.link<DateTime.Utc>()(CalendarDay, {
      decode: SchemaGetter.transform(fromDayText),
      encode: dayTextOf
    })
})

const authoringDay = CalendarDay.pipe(
  S.decodeTo(
    utcDay,
    SchemaTransformation.makeTransformation({
      decode: SchemaGetter.transform(fromDayText),
      encode: dayTextOf
    })
  )
)

/**
 * How an entry was made: written by a person, or by a model on a day
 *
 * @see {@link Made.Encoded} for the input alternatives `Written.Encoded` and `Model.Encoded`
 * @category models
 */
export const Made = S.TaggedUnion({
  Written: {},
  Model: {
    model: S.String.check(S.isMinLength(1), S.isMaxLength(200)).pipe(
      S.annotateKey({ description: "The id of the model that wrote it, as the model service names it" })
    ),
    on: authoringDay.pipe(S.annotateKey({ description: "The day the model wrote it" }))
  }
}).pipe($I.annotate("Made", { description: "How an entry was made: written by a person, or by a model on a day" }))
export type Made = typeof Made.Type
export declare namespace Made {
  /**
   * A translation written by a person.
   *
   * @category models
   */
  export type Written = Extract<Made, { readonly _tag: "Written" }>
  /**
   * The encoded provenance marker for a manually written translation.
   *
   * @category models
   */
  export namespace Written {
    /**
     * The tag recording that a person wrote the translation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Written"
    }
  }
  /**
   * A translation produced by a model with its provenance.
   *
   * @category models
   */
  export type Model = Extract<Made, { readonly _tag: "Model" }>
  /**
   * The encoded provenance fields for a model translation.
   *
   * @category models
   */
  export namespace Model {
    /**
     * The model and generation information recorded for a translation.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Model"
      readonly model: string
      readonly on: string
    }
  }
  /**
   * The provenance of a translation, whether manually written or model-produced.
   *
   * @see {@link Made} for the schema that distinguishes the cases `Written.Encoded` and `Model.Encoded`
   * @category models
   */
  export type Encoded = Written.Encoded | Model.Encoded
}

/**
 * One translated entry of a catalog
 *
 * @see {@link Entry.Encoded} for fields such as `text` and `sourceHash`
 * @category models
 */
export class Entry extends S.Opaque<Entry, { readonly brand: unique symbol }>()(
  S.Struct({
    text: MessageText.pipe(S.annotateKey({ description: "The message in this language" })),
    sourceHash: SourceHash.pipe(S.annotateKey({ description: "The hash of the English it was made from" })),
    made: Made.pipe(S.annotateKey({ description: "How it was made" })),
    reviewed: S.Boolean.pipe(S.annotateKey({ description: "Whether a person has reviewed it" }))
  }).pipe($I.annotate("Entry", { description: "One translated entry of a catalog" }))
) {}
export declare namespace Entry {
  /**
   * A translated message, its source hash and its recorded provenance.
   *
   * @see {@link Entry} for the schema that checks fields such as `text` and `sourceHash`
   * @category models
   */
  export interface Encoded {
    readonly text: MessageText.Encoded
    readonly sourceHash: SourceHash.Encoded
    readonly made: Made.Encoded
    readonly reviewed: boolean
  }
}

class ModelEntryOnWire extends S.Opaque<ModelEntryOnWire, { readonly brand: unique symbol }>()(
  S.TaggedStruct("Model", {
    model: S.toEncoded(Made.cases.Model.fields.model),
    on: S.toEncoded(Made.cases.Model.fields.on)
  }).pipe($I.annotate("ModelEntryOnWire", { description: "The encoded model author and authoring day" }))
) {}

/**
 * An entry produced by the fill command, including the reviewer's current decision.
 *
 * @category constructors
 */
export const modelEntry = (input: {
  readonly text: string
  readonly sourceHash: string
  readonly model: string
  readonly on: string
  readonly reviewed: boolean
}): Entry.Encoded => ({
  text: input.text,
  sourceHash: input.sourceHash,
  made: ModelEntryOnWire.make({ model: input.model, on: input.on }),
  reviewed: input.reviewed
})

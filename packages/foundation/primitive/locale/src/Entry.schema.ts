/**
 * One translated entry of a catalog: its MessageFormat 2 text, the hash of the English it was made from, how it was
 * made and whether a person has reviewed it.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { sha256 } from "@noble/hashes/sha2.js"
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js"
import { parseMessage, validate } from "messageformat"

import { CalendarDay } from "@beep/schema/LocalDate"

import { $LocaleId } from "./internal/identity.ts"

const $I = $LocaleId.create("Entry")

/** Whether a text parses and validates as MessageFormat 2; the library throws on either failure. */
const readable = (text: string): boolean =>
  O.isSome(O.liftThrowable((source: string) => validate(parseMessage(source)))(text))

/**
 * A message in Unicode MessageFormat 2 that parses and validates
 *
 * @category models
 */
export const MessageText = S.String.check(S.makeFilter(readable, { expected: "MessageFormat 2 text" })).pipe(
  S.brand("MessageText"),
  $I.annoteSchema("MessageText", { description: "A message in Unicode MessageFormat 2 that parses and validates" })
)
export type MessageText = typeof MessageText.Type
export declare namespace MessageText {
  export type Encoded = string
}

/**
 * The SHA-256, in lower-case hex, of the NFC English an entry was made from
 *
 * @category models
 */
export const SourceHash = S.String.check(S.isPattern(/^[0-9a-f]{64}$/)).pipe(
  S.brand("SourceHash"),
  $I.annoteSchema("SourceHash", {
    description: "The SHA-256, in lower-case hex, of the NFC English an entry was made from"
  })
)
export type SourceHash = typeof SourceHash.Type
export declare namespace SourceHash {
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

/**
 * How an entry was made: written by a person, or by a model on a day
 *
 * @category models
 */
export const Made = S.TaggedUnion({
  Written: {},
  Model: {
    model: S.String.check(S.isMinLength(1), S.isMaxLength(200)).pipe(
      S.annotateKey({ description: "The id of the model that wrote it, as the model service names it" })
    ),
    on: CalendarDay.pipe(S.annotateKey({ description: "The day the model wrote it" }))
  }
}).pipe($I.annoteSchema("Made", { description: "How an entry was made: written by a person, or by a model on a day" }))
export type Made = typeof Made.Type
export declare namespace Made {
  export type Written = Extract<Made, { readonly _tag: "Written" }>
  export namespace Written {
    export interface Encoded {
      readonly _tag: "Written"
    }
  }
  export type Model = Extract<Made, { readonly _tag: "Model" }>
  export namespace Model {
    export interface Encoded {
      readonly _tag: "Model"
      readonly model: string
      readonly on: string
    }
  }
  export type Encoded = Written.Encoded | Model.Encoded
}

/**
 * One translated entry of a catalog
 *
 * @category models
 */
export class Entry extends S.Opaque<Entry, { readonly brand: unique symbol }>()(
  S.Struct({
    text: MessageText.pipe(S.annotateKey({ description: "The message in this language" })),
    sourceHash: SourceHash.pipe(S.annotateKey({ description: "The hash of the English it was made from" })),
    made: Made.pipe(S.annotateKey({ description: "How it was made" })),
    reviewed: S.Boolean.pipe(S.annotateKey({ description: "Whether a person has reviewed it" }))
  }).pipe($I.annoteSchema("Entry", { description: "One translated entry of a catalog" }))
) {}
export declare namespace Entry {
  export interface Encoded {
    readonly text: MessageText.Encoded
    readonly sourceHash: SourceHash.Encoded
    readonly made: Made.Encoded
    readonly reviewed: boolean
  }
}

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
  made: Made.cases.Model.make({ model: input.model, on: CalendarDay.make(input.on) }),
  reviewed: input.reviewed
})

/**
 * The mark a catalog write leaves, as its marker row is keyed: its event's stream and number, as one text. The one
 * thing not to break: the mark reads back into the place it was written from.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Tuple from "effect/Tuple"

import { withStatics } from "@beep/schema/SchemaUtils"

import { WritePlace } from "@inventory/kernel/EventPlace"

import { $I } from "../../internal/identity.ts"

/**
 * The mark a write leaves: its event's stream and number
 *
 * **Details**
 *
 * The mark a write leaves, as the marker row is keyed: its event's stream, a `:` and the event's number. Read into the
 * place it names, and written back as the same text; a stream may hold a `:` of its own (a SKU's key can).
 *
 * @see {@link WriteMark.Encoded} for the marker text it is supplied as.
 *
 * @category models
 */
export const WriteMark = S.TemplateLiteralParser([
  S.String.check(S.isMinLength(1)),
  ":",
  S.String.check(S.isPattern(/^[1-9][0-9]*$/, { expected: "an event's number, from 1" })).pipe(
    S.decodeTo(S.FiniteFromString),
    S.decodeTo(S.Int)
  )
]).pipe(
  S.decodeTo(WritePlace, {
    decode: SchemaGetter.transform(([stream, , seq]) => ({ stream, seq })),
    encode: SchemaGetter.transform(({ stream, seq }: WritePlace.Encoded) => Tuple.make(stream, ":", seq))
  }),
  $I.annotate("WriteMark", { description: "The mark a write leaves: its event's stream and number" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
export type WriteMark = typeof WriteMark.Type
export declare namespace WriteMark {
  /**
   * The `WriteMark` shape as it is encoded.
   *
   * @see {@link WriteMark} for the schema that reads this input.
   *
   * @category models
   */
  export type Encoded = `${string}:${string}`
}

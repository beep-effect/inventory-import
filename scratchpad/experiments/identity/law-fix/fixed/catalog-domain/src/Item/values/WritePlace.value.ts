/**
 * Where an event is in its item's stream. The one thing not to break: a write is made once for each place.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Tuple from "effect/Tuple"

import { $I } from "../../internal/identity.ts"

/**
 * Where an event is in its item's stream: the stream and the event's number in it. A write is made once for each.
 *
 * @category models
 * @since 0.0.0
 */
export class WritePlace extends S.Opaque<WritePlace, { readonly brand: unique symbol }>()(
  S.Struct({
    stream: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The item's stream" })),
    seq: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The event's number in that stream, from 1" })
    )
  }).pipe($I.annotate("WritePlace", { description: "Where an event is in its item's stream: what makes each write happen once" }))
) {}
/**
 * The encoded side of `WritePlace`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace WritePlace {
  export interface Encoded {
    readonly stream: string
    readonly seq: number
  }
}

/**
 * The mark a write leaves, as the marker row is keyed: its event's stream, a `:` and the event's number. Read into the
 * place it names, and written back as the same text; a stream may hold a `:` of its own (a SKU's key can).
 *
 * @category models
 * @since 0.0.0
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
  $I.annotate("WriteMark", { description: "The mark a write leaves: its event's stream and number" })
)
/**
 * The decoded value of `WriteMark`: the place the mark names.
 *
 * @category models
 * @since 0.0.0
 */
export type WriteMark = typeof WriteMark.Type
/**
 * `WriteMark` stored: the mark's text.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace WriteMark {
  export type Encoded = `${string}:${string}`
}

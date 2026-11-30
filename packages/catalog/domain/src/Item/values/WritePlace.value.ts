/**
 * Where an event is in its item's stream. The one thing not to break: a write is made once for each place.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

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
  }).annotate({ description: "Where an event is in its item's stream: what makes each write happen once" })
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

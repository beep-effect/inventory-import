/**
 * Where an event is in its stream: what every context's projections key their writes by. The one thing not to break:
 * a write is made once for each place.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * Where an event is in its stream: what makes each write happen once
 *
 * **Details**
 *
 * Where an event is in its aggregate's stream: the stream and the event's number in it. A projection's write is made
 * once for each.
 *
 * @see {@link WritePlace.Encoded} for the stream and number it is supplied as.
 *
 * @category models
 */
export class WritePlace extends S.Opaque<WritePlace, { readonly brand: unique symbol }>()(
  S.Struct({
    stream: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The event's stream" })),
    seq: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The event's number in that stream, from 1" })
    )
  }).pipe(
    $I.annotate("WritePlace", {
      description: "Where an event is in its stream: what makes each write happen once"
    })
  )
) {}
export declare namespace WritePlace {
  /**
   * The `WritePlace` shape as it is encoded.
   *
   * @see {@link WritePlace} for the schema that reads this input.
   *
   * @category models
   */
  export interface Encoded {
    readonly stream: string
    readonly seq: number
  }
}

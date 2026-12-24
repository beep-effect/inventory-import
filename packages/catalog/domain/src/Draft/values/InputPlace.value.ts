/**
 * Where an event is in its stream, the key that makes each write of `DraftRows` happen once. The one thing not to
 * break: a stream and a number from 1 name one event, so a write handed twice under one place is written once.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * Where an event is in its stream: what makes each write happen once
 *
 * **Details**
 *
 * Where an event is in its stream: the stream and the event's number in it. A write is made once for each.
 *
 * @see {@link InputPlace.Encoded} for the `stream` and `seq` fields
 * @category models
 */
export class InputPlace extends S.Opaque<InputPlace, { readonly brand: unique symbol }>()(
  S.Struct({
    stream: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({ description: "The stream of the import or of the act on a group" })
    ),
    seq: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "The event's number in that stream, from 1" })
    )
  }).pipe(
    $I.annotate("InputPlace", { description: "Where an event is in its stream: what makes each write happen once" })
  )
) {}
export declare namespace InputPlace {
  /**
   * The `InputPlace` shape as it is encoded.
   *
   * @see {@link InputPlace} for the schema that checks the `stream` and `seq` fields
   * @category models
   */
  export interface Encoded {
    readonly stream: string
    readonly seq: number
  }
}

/**
 * The marker identifying a single in-flight read, even if another starts at the same time.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"

/** The identity of an outstanding request and the time it started. */
export class Out extends S.Opaque<Out, { readonly brand: unique symbol }>()(
  S.Struct({
    at: S.DateTimeUtc.annotateKey({ description: "When the request started" })
  }).annotate({ description: "The marker for one outstanding request" })
) {}

export declare namespace Out {
  export interface Encoded {
    readonly at: DateTime.Utc
  }
}

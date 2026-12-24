/**
 * A request before transmission, with the two independent pace counters supplied by its owner.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * The intercepted request and its pace counters
 *
 * **Details**
 *
 * The transport adapter captures the request before transmission.
 *
 * @see {@link GuardRequest.Encoded} for fields such as `url` and `method`
 * @category models
 */
export class GuardRequest extends S.Opaque<GuardRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(S.annotateKey({ description: "Absolute intercepted URL" })),
    method: S.NonEmptyString.pipe(S.annotateKey({ description: "HTTP request method" })),
    headers: S.Record(S.String, S.String).pipe(S.annotateKey({ description: "Request headers from the transport" })),
    body: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Request or frame payload" })),
    socket: S.Boolean.pipe(S.annotateKey({ description: "Whether the input is a WebSocket frame" })),
    apiRequestsLastMinute: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "API requests already released in the last minute" })
    ),
    elapsedSincePreviousActionMs: S.optionalKey(S.Int.check(S.isGreaterThanOrEqualTo(0))).pipe(
      S.annotateKey({ description: "Elapsed time since the prior agent action in milliseconds" })
    ),
    signingIn: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether the person is still signing in, before the landing check succeeds" })
    ),
    writesHeld: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({ description: "Whether listed writes are held: the browser that sends it is not recording" })
    )
  }).pipe($I.annotate("GuardRequest", { description: "The intercepted request and its pace counters" }))
) {}

export declare namespace GuardRequest {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link GuardRequest} for the schema that checks fields such as `url` and `method`
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly method: string
    readonly headers: R.ReadonlyRecord<string, string>
    readonly body?: string
    readonly socket: boolean
    readonly apiRequestsLastMinute: number
    readonly elapsedSincePreviousActionMs?: number
    readonly signingIn?: boolean
    readonly writesHeld?: boolean
  }
}

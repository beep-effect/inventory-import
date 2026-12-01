/**
 * What `GET /api/otlp/status` answers, written by the server (src/server/Telemetry.layer.ts) and read by the page
 * (src/web/lib/Telemetry.layer.ts) through this one schema. The browser's telemetry is not versioned with the API, so
 * it lives beside `v1`, not in it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** Whether the server forwards the browser's telemetry to a collector. */
export class OtlpStatus extends S.Opaque<OtlpStatus, { readonly brand: unique symbol }>()(
  S.Struct({
    on: S.Boolean.pipe(S.annotateKey({ description: "True when a collector is configured and batches are forwarded" }))
  }).annotate({ description: "Whether the server forwards the browser's telemetry" })
) {}

/** The encoded form of `OtlpStatus`. */
export declare namespace OtlpStatus {
  export interface Encoded {
    readonly on: boolean
  }
}

/**
 * What `GET /api/otlp/status` answers, written by the server (src/server/Telemetry.layer.ts) and read by the page
 * (src/web/Telemetry/Telemetry.layer.ts) through this one schema. The browser's telemetry is not versioned with the API, so
 * it lives beside `v1`, not in it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Where the browser posts its telemetry: `${otlpPrefix}/v1/<signal>`, one route a signal.
 *
 * @category constants
 */
export const otlpPrefix = "/api/otlp"

/**
 * Where the page asks whether its telemetry is forwarded (`OtlpStatus`).
 *
 * @category constants
 */
export const otlpStatusPath = `${otlpPrefix}/status`

/**
 * The OTLP signals the page posts
 *
 * **Details**
 *
 * The OTLP signals the page posts, each at `${otlpPrefix}/v1/<signal>`.
 *
 * @category models
 */
// literal-case: OTLP signal path segments.
export const OtlpSignal = LiteralKit(["traces", "logs", "metrics"]).pipe(
  $I.annotate("OtlpSignal", {
    description: "The OTLP signals the page posts"
  })
)

export type OtlpSignal = typeof OtlpSignal.Type

export declare namespace OtlpSignal {
  /**
   * The OTLP signal name used as the final segment of the collector URL.
   *
   * @category models
   */
  // literal-case: OTLP signal path segments.
  export type Encoded = "traces" | "logs" | "metrics"
}

/**
 * Where the page posts one signal's batches.
 *
 * @category converting
 */
export const otlpSignalPath = (signal: OtlpSignal) => `${otlpPrefix}/v1/${signal}` as const

/**
 * Whether the server forwards the browser's telemetry
 *
 * **Details**
 *
 * Whether the server forwards the browser's telemetry to a collector.
 *
 * @category models
 */
export class OtlpStatus extends S.Opaque<OtlpStatus, { readonly brand: unique symbol }>()(
  S.Struct({
    on: S.Boolean.pipe(S.annotateKey({ description: "True when a collector is configured and batches are forwarded" }))
  }).pipe($I.annotate("OtlpStatus", { description: "Whether the server forwards the browser's telemetry" }))
) {}

export declare namespace OtlpStatus {
  /**
   * The encoded form of `OtlpStatus`.
   *
   * @category models
   */
  export interface Encoded {
    readonly on: boolean
  }
}

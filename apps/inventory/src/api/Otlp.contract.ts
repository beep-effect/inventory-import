/**
 * Defines the browser's telemetry routes and the status response that tells the page whether to send telemetry.
 * The Worker and the page share that response schema. OTLP supplies its own protocol version.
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
 * @see {@link OtlpSignal.Encoded} for the input alternatives including `"traces"` and `"logs"`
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
   * @see {@link OtlpSignal} for the schema that distinguishes the cases including `"traces"` and `"logs"`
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
 * @see {@link OtlpStatus.Encoded} for the `on` field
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
   * @see {@link OtlpStatus} for the schema that checks the `on` field
   * @category models
   */
  export interface Encoded {
    readonly on: boolean
  }
}

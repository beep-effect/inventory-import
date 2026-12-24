/**
 * The identity and recorded start time in a Grok Build session summary.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * A Grok session identifier safe in a relative evidence path
 *
 * @see {@link GrokSessionId.Encoded} for the grok session id supplied as a string
 * @category models
 */
export const GrokSessionId = S.String.check(S.isPattern(/^[A-Za-z0-9_-]+$/)).pipe(
  $I.annotate("GrokSessionId", { description: "A Grok session identifier safe in a relative evidence path" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type GrokSessionId = typeof GrokSessionId.Type
export declare namespace GrokSessionId {
  /**
   * The GrokSessionId representation on the wire.
   *
   * @see {@link GrokSessionId} for the schema that checks the grok session id supplied as a string
   * @category models
   */
  export type Encoded = string
}

class GrokInfo extends S.Opaque<GrokInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    id: GrokSessionId.pipe(S.annotateKey({ description: "Native Grok session identifier" })),
    cwd: S.NonEmptyString.pipe(S.annotateKey({ description: "Working directory recorded by Grok" }))
  }).pipe($I.annotate("GrokInfo", { description: "Native identity and scoped working directory" }))
) {}

class GrokSummaryData extends S.Opaque<GrokSummaryData, { readonly brand: unique symbol }>()(
  S.Struct({
    info: GrokInfo.pipe(S.annotateKey({ description: "Recorded session identity" })),
    created_at: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "Session creation time" })),
    current_model_id: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Model identifier recorded in the summary" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("GrokSummaryData", { description: "Native Grok Build summary data" }))
) {}

/**
 * Native Grok Build summary with start time and working directory
 *
 * @see {@link GrokSummary.Encoded} for the grok summary supplied as a string
 * @category models
 */
export const GrokSummary = GrokSummaryData.pipe(
  S.fromJsonString,
  $I.annotate("GrokSummary", { description: "Native Grok Build summary with start time and working directory" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
export type GrokSummary = typeof GrokSummary.Type
export declare namespace GrokSummary {
  /**
   * The GrokSummary representation on the wire.
   *
   * @see {@link GrokSummary} for the schema that checks the grok summary supplied as a string
   * @category models
   */
  export type Encoded = string
}

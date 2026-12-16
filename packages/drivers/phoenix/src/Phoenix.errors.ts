/**
 * The one failure of the Phoenix driver: which operation failed and why, in words that never hold the API key or a
 * payload.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * The operations of the Phoenix driver, as its failures name them.
 *
 * **Example** (Checking an operation)
 *
 * ```ts
 * import { PhoenixOperation } from "@beep/phoenix/PhoenixError"
 *
 * PhoenixOperation.is.CreateDataset("CreateDataset")
 * // => true
 * ```
 *
 * @see {@link PhoenixOperation.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PhoenixOperation = LiteralKit([
  "AddAnnotation",
  "AppendDatasetExamples",
  "CreateDataset",
  "CreateExperiment",
  "CreatePrompt",
  "Doctor",
  "GetDatasetExamples",
  "GetDatasetInfo",
  "GetExperimentInfo",
  "GetPrompt",
  "Init"
]).pipe(
  $I.annotate("PhoenixOperation", { description: "The operations of the Phoenix driver, as its failures name them." })
)

export type PhoenixOperation = typeof PhoenixOperation.Type

export declare namespace PhoenixOperation {
  /**
   * Encoded string literal for {@link PhoenixOperation}.
   *
   * @see {@link PhoenixOperation} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "AddAnnotation"
    | "AppendDatasetExamples"
    | "CreateDataset"
    | "CreateExperiment"
    | "CreatePrompt"
    | "Doctor"
    | "GetDatasetExamples"
    | "GetDatasetInfo"
    | "GetExperimentInfo"
    | "GetPrompt"
    | "Init"
}

/**
 * Redacted technical failure reasons emitted by the Phoenix driver.
 *
 * **Details**
 *
 * `Config` is a setting the layer could not read; `Transport` a call to Phoenix that failed; `ResponseDecoding` an
 * answer the driver cannot read into its models.
 *
 * @see {@link PhoenixErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PhoenixErrorReason = LiteralKit(["Config", "Transport", "ResponseDecoding"]).pipe(
  $I.annotate("PhoenixErrorReason", {
    description: "Redacted technical failure reasons emitted by the Phoenix driver."
  })
)

export type PhoenixErrorReason = typeof PhoenixErrorReason.Type

export declare namespace PhoenixErrorReason {
  /**
   * Encoded string literal for {@link PhoenixErrorReason}.
   *
   * @see {@link PhoenixErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Config" | "Transport" | "ResponseDecoding"
}

/**
 * Redacted technical failure raised inside the Phoenix driver boundary.
 *
 * **Details**
 *
 * `message` never holds the API key or a payload sent or received.
 *
 * **Example** (A failed health check)
 *
 * ```ts
 * import { PhoenixError } from "@beep/phoenix/PhoenixError"
 *
 * const error = PhoenixError.make({ operation: "Doctor", reason: "Transport", message: "Phoenix Doctor failed." })
 * error.reason
 * // => "Transport"
 * ```
 *
 * @see {@link PhoenixError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class PhoenixError extends S.TaggedError<PhoenixError, { readonly brand: unique symbol }>($I.id("PhoenixError"))(
  "PhoenixError",
  {
    operation: PhoenixOperation.pipe(S.annotateKey({ description: "The driver operation that failed" })),
    reason: PhoenixErrorReason.pipe(S.annotateKey({ description: "Why the operation failed" })),
    message: S.String.pipe(
      S.annotateKey({ description: "What failed, in words that never hold a secret or a payload" })
    )
  },
  {
    description: "Redacted technical failure raised inside the Phoenix driver boundary."
  }
) {
  static readonly equivalence = S.toEquivalence(PhoenixError)
}

export declare namespace PhoenixError {
  /**
   * Encoded representation of {@link PhoenixError}.
   *
   * @see {@link PhoenixError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PhoenixError"
    readonly operation: PhoenixOperation.Encoded
    readonly reason: PhoenixErrorReason.Encoded
    readonly message: string
  }
}

/**
 * Why a span lookup failed. None of them means the span was not stored.
 *
 * @see {@link PhoenixSpanReadErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export const PhoenixSpanReadErrorReason = LiteralKit([
  "Configuration",
  "Busy",
  "Transport",
  "TimedOut",
  "Http",
  "NotFound",
  "Oversize",
  "InvalidResponse",
  "Ambiguous"
]).pipe(
  $I.annotate("PhoenixSpanReadErrorReason", {
    description: "Why a span lookup failed. None of them means the span was not stored."
  })
)

export type PhoenixSpanReadErrorReason = typeof PhoenixSpanReadErrorReason.Type

export declare namespace PhoenixSpanReadErrorReason {
  /**
   * Encoded string literal for {@link PhoenixSpanReadErrorReason}.
   *
   * @see {@link PhoenixSpanReadErrorReason} for the schema that decodes and checks this encoded input.
   * @category errors
   */
  export type Encoded =
    | "Configuration"
    | "Busy"
    | "Transport"
    | "TimedOut"
    | "Http"
    | "NotFound"
    | "Oversize"
    | "InvalidResponse"
    | "Ambiguous"
}

/**
 * A span lookup that failed, carrying only its reason and never any of the answer.
 *
 * **Example** (Refusing an answer too large to be read)
 *
 * ```ts
 * import { PhoenixSpanReadError } from "@beep/phoenix/PhoenixError"
 *
 * PhoenixSpanReadError.make({ reason: "Oversize" }).reason
 * // => "Oversize"
 * ```
 *
 * @see {@link PhoenixSpanReadError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class PhoenixSpanReadError extends S.TaggedError<PhoenixSpanReadError, { readonly brand: unique symbol }>(
  $I.id("PhoenixSpanReadError")
)(
  "PhoenixSpanReadError",
  {
    reason: PhoenixSpanReadErrorReason.pipe(S.annotateKey({ description: "Why the lookup failed" }))
  },
  {
    description: "A span lookup that failed, carrying only its reason and never any of the answer."
  }
) {
  static readonly equivalence = S.toEquivalence(PhoenixSpanReadError)

  /**
   * Whether a value is a failed span lookup.
   *
   * @category predicates
   */
  static readonly is = S.is(PhoenixSpanReadError)
}

export declare namespace PhoenixSpanReadError {
  /**
   * Encoded representation of {@link PhoenixSpanReadError}.
   *
   * @see {@link PhoenixSpanReadError} for the schema that decodes and checks this encoded input.
   * @category errors
   */
  export interface Encoded {
    readonly _tag: "PhoenixSpanReadError"
    readonly reason: PhoenixSpanReadErrorReason.Encoded
  }
}

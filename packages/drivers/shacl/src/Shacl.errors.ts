/**
 * The failure of the shacl-engine driver: why the engine could not be loaded, could not hold a dataset or could not
 * validate one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * shacl-engine driver failure reason.
 *
 * **Details**
 *
 * `ImportFailed` is an engine package that would not load, `AdapterInvariant` a module or report the driver could not
 * use, `DatasetLoadFailed` a quad the engine's dataset refused, and `ValidationFailed` a validation the engine could
 * not finish.
 *
 * **Example** (Check a reason)
 *
 * ```ts
 * import { ShaclEngineErrorReason } from "@beep/shacl/Shacl"
 *
 * ShaclEngineErrorReason.is.ValidationFailed("ValidationFailed") // => true
 * ```
 *
 * @see {@link ShaclEngineErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const ShaclEngineErrorReason = LiteralKit([
  "ImportFailed",
  "AdapterInvariant",
  "DatasetLoadFailed",
  "ValidationFailed"
]).pipe(
  $I.annotate("ShaclEngineErrorReason", {
    description: "shacl-engine driver failure reason."
  })
)

export type ShaclEngineErrorReason = typeof ShaclEngineErrorReason.Type

export declare namespace ShaclEngineErrorReason {
  /**
   * Encoded string literal for {@link ShaclEngineErrorReason}.
   *
   * @see {@link ShaclEngineErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "ImportFailed" | "AdapterInvariant" | "DatasetLoadFailed" | "ValidationFailed"
}

/**
 * Typed shacl-engine driver error.
 *
 * **Details**
 *
 * `message` is the engine's own words when it gave any, or a sentence naming what the driver could not do.
 *
 * **Example** (Make a validation failure)
 *
 * ```ts
 * import { ShaclEngineError } from "@beep/shacl/Shacl"
 *
 * const error = ShaclEngineError.make({
 *   reason: "ValidationFailed",
 *   message: "The SHACL engine rejected the shapes graph."
 * })
 * error.reason // => "ValidationFailed"
 * ```
 *
 * @see {@link ShaclEngineError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class ShaclEngineError extends S.TaggedError<ShaclEngineError, { readonly brand: unique symbol }>(
  $I.id("ShaclEngineError")
)(
  "ShaclEngineError",
  {
    reason: ShaclEngineErrorReason,
    message: S.String
  },
  {
    description: "Typed shacl-engine driver error."
  }
) {
  static readonly equivalence = S.toEquivalence(ShaclEngineError)
}

export declare namespace ShaclEngineError {
  /**
   * Wire shape of a {@link ShaclEngineError}.
   *
   * @see {@link ShaclEngineError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ShaclEngineError"
    readonly reason: ShaclEngineErrorReason.Encoded
    readonly message: string
  }
}

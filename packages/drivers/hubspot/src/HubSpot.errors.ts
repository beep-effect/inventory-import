/**
 * The one failure of the HubSpot driver: why a form submission, a contact upsert or a layer failed, in words that
 * never hold the token or the submitted values.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Redacted technical failure reasons emitted by the HubSpot driver.
 *
 * **Details**
 *
 * `Config` is an account or origin the layer could not read; `RequestEncoding` a request that could not be written as
 * JSON; `Transport` a request that broke on the way; `ResponseStatus` an answer outside 2xx; `ResponseDecoding` an
 * answer that is not the JSON HubSpot documents.
 *
 * **Example** (Checking a reason)
 *
 * ```ts
 * import { HubSpotErrorReason } from "@beep/hubspot/HubSpotError"
 *
 * HubSpotErrorReason.is.Transport("Transport")
 * // => true
 * ```
 *
 * @see {@link HubSpotErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const HubSpotErrorReason = LiteralKit([
  "Config",
  "RequestEncoding",
  "Transport",
  "ResponseStatus",
  "ResponseDecoding"
]).pipe(
  $I.annotate("HubSpotErrorReason", {
    description: "Redacted technical failure reasons emitted by the HubSpot driver."
  })
)

export type HubSpotErrorReason = typeof HubSpotErrorReason.Type

export declare namespace HubSpotErrorReason {
  /**
   * Encoded string literal for {@link HubSpotErrorReason}.
   *
   * @see {@link HubSpotErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Config" | "RequestEncoding" | "Transport" | "ResponseStatus" | "ResponseDecoding"
}

/**
 * Redacted technical failure raised inside the HubSpot driver boundary.
 *
 * **Details**
 *
 * `message` never holds the token or a submitted value. `status` is HubSpot's HTTP status when the failure came from
 * its answer; `formGuid` and `url` name the form and the address the failed request was for, when there was one.
 *
 * **Example** (A failure with no status)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { HubSpotError } from "@beep/hubspot/HubSpotError"
 *
 * const error = HubSpotError.make({ reason: "Transport", message: "HubSpot request failed in transport." })
 * O.isNone(error.status)
 * // => true
 * ```
 *
 * @see {@link HubSpotError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class HubSpotError extends S.TaggedError<HubSpotError, { readonly brand: unique symbol }>($I.id("HubSpotError"))(
  "HubSpotError",
  {
    reason: HubSpotErrorReason.pipe(S.annotateKey({ description: "Why the driver failed" })),
    message: S.String.pipe(S.annotateKey({ description: "What failed, in words that never hold a secret" })),
    status: S.Int.pipe(
      S.annotateKey({ description: "HubSpot's HTTP status, when the failure came from its answer" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    formGuid: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The form the failed submission was for, when it was one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    url: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The HubSpot address the failed request was sent to, when one was built" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description: "Redacted technical failure raised inside the HubSpot driver boundary."
  }
) {
  static readonly equivalence = S.toEquivalence(HubSpotError)
  static readonly encodeEffect = S.encodeEffect(HubSpotError)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(HubSpotError)
}

export declare namespace HubSpotError {
  /**
   * Encoded representation of {@link HubSpotError}.
   *
   * @see {@link HubSpotError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "HubSpotError"
    readonly reason: HubSpotErrorReason.Encoded
    readonly message: string
    readonly status?: number
    readonly formGuid?: string
    readonly url?: string
  }
}

/**
 * The one failure of the Firecrawl driver: why a scrape or a layer failed, in words that never hold the key.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Redacted technical failure reasons emitted by the Firecrawl driver.
 *
 * **Details**
 *
 * `Config` is a key or origin the layer could not read; `Transport` a request or answer stream that broke;
 * `Unauthorized` (401, 402 or 403) and `RateLimited` (429) Firecrawl's refusals; `ResponseStatus` any other status
 * outside 2xx; `ResponseBound` an answer above the bound; `ResponseDecoding` an answer that is not UTF-8 JSON of a
 * scrape; `ScrapeFailed` a scrape Firecrawl reported as failed; `UnsupportedContent` a PDF target.
 *
 * **Example** (Checking a reason)
 *
 * ```ts
 * import { FirecrawlErrorReason } from "@beep/firecrawl/FirecrawlError"
 *
 * FirecrawlErrorReason.is.RateLimited("RateLimited")
 * // => true
 * ```
 *
 * @see {@link FirecrawlErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const FirecrawlErrorReason = LiteralKit([
  "Config",
  "Transport",
  "Unauthorized",
  "RateLimited",
  "ResponseStatus",
  "ResponseBound",
  "ResponseDecoding",
  "ScrapeFailed",
  "UnsupportedContent"
]).pipe(
  $I.annotate("FirecrawlErrorReason", {
    description: "Redacted technical failure reasons emitted by the Firecrawl driver."
  })
)

export type FirecrawlErrorReason = typeof FirecrawlErrorReason.Type

export declare namespace FirecrawlErrorReason {
  /**
   * Encoded string literal for {@link FirecrawlErrorReason}.
   *
   * @see {@link FirecrawlErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "Config"
    | "Transport"
    | "Unauthorized"
    | "RateLimited"
    | "ResponseStatus"
    | "ResponseBound"
    | "ResponseDecoding"
    | "ScrapeFailed"
    | "UnsupportedContent"
}

/**
 * Redacted technical failure raised inside the Firecrawl driver boundary.
 *
 * **Details**
 *
 * `message` never holds the key. `status` is Firecrawl's HTTP status when the failure came from its answer, and none
 * otherwise.
 *
 * **Example** (A failure with no status)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { FirecrawlError } from "@beep/firecrawl/FirecrawlError"
 *
 * const error = FirecrawlError.make({ reason: "Transport", message: "Firecrawl request failed in transport." })
 * O.isNone(error.status)
 * // => true
 * ```
 *
 * @see {@link FirecrawlError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class FirecrawlError extends S.TaggedError<FirecrawlError, { readonly brand: unique symbol }>(
  $I.id("FirecrawlError")
)(
  "FirecrawlError",
  {
    reason: FirecrawlErrorReason.pipe(S.annotateKey({ description: "Why the driver failed" })),
    message: S.String.pipe(S.annotateKey({ description: "What failed, in words that never hold the key" })),
    status: S.OptionFromOptionalKey(S.Int).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Firecrawl's HTTP status, when the failure came from its answer" })
    )
  },
  {
    description: "Redacted technical failure raised inside the Firecrawl driver boundary."
  }
) {}

export declare namespace FirecrawlError {
  /**
   * Encoded representation of {@link FirecrawlError}.
   *
   * @see {@link FirecrawlError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "FirecrawlError"
    readonly reason: FirecrawlErrorReason.Encoded
    readonly message: string
    readonly status?: number
  }
}

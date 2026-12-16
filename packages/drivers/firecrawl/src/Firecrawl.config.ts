/**
 * What the Firecrawl driver is built from: its API origin, where its key is kept, the largest answer it keeps, and
 * the settings its layers accept.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { URLStr } from "@beep/schema/URL"

import { $I } from "./internal/identity.ts"

/**
 * The origin of Firecrawl's hosted API, used when none is configured.
 *
 * **Example** (Reading the default origin)
 *
 * ```ts
 * import { FIRECRAWL_API_URL } from "@beep/firecrawl/FirecrawlConfig"
 *
 * FIRECRAWL_API_URL
 * // => "https://api.firecrawl.dev"
 * ```
 *
 * @category constants
 */
export const FIRECRAWL_API_URL = "https://api.firecrawl.dev" as const

/**
 * Where the Firecrawl API key is kept: a 1Password reference, never the key itself.
 *
 * **Details**
 *
 * The live layer reads the key from `FIRECRAWL_API_KEY`; a launcher resolves this reference into that variable.
 *
 * **Example** (Reading the key's reference)
 *
 * ```ts
 * import { FIRECRAWL_API_KEY_REFERENCE } from "@beep/firecrawl/FirecrawlConfig"
 *
 * FIRECRAWL_API_KEY_REFERENCE
 * // => "op://BEEP_SECRETS/BEEP_SECRETS/AI_FIRECRAWL_API_KEY"
 * ```
 *
 * @category constants
 */
export const FIRECRAWL_API_KEY_REFERENCE = "op://BEEP_SECRETS/BEEP_SECRETS/AI_FIRECRAWL_API_KEY" as const

/**
 * The largest scrape answer, in bytes, the driver keeps when none is configured.
 *
 * **Example** (Reading the default bound)
 *
 * ```ts
 * import { FIRECRAWL_MAX_RESPONSE_BYTES } from "@beep/firecrawl/FirecrawlConfig"
 *
 * FIRECRAWL_MAX_RESPONSE_BYTES
 * // => 20000000
 * ```
 *
 * @category constants
 */
export const FIRECRAWL_MAX_RESPONSE_BYTES = 20_000_000 as const

/** An API origin as the driver keeps it: a URL with no slash at its end. */
const NormalizedApiUrl = S.String.check(
  S.makeFilter((value) => URLStr.is(value) && !Str.endsWith("/")(value), {
    title: "Normalized Firecrawl API URL",
    description: "A valid Firecrawl API origin without trailing slashes.",
    expected: "a URL without a trailing slash",
    arbitraryConstraint: { patterns: [{ source: "^https://[a-z]{1,12}\\.example$", flags: "" }] }
  })
)

const apiUrlDefault = Effect.succeed<string>(FIRECRAWL_API_URL)

/** An API origin as given, its trailing slashes dropped when it is read; the hosted origin when none is given. */
const ApiUrl = S.String.pipe(
  S.decodeTo(NormalizedApiUrl, SchemaTransformation.transform({ decode: Str.replace(/\/+$/, ""), encode: identity })),
  S.withConstructorDefault(apiUrlDefault),
  S.withDecodingDefaultTypeKey(apiUrlDefault)
)

const maxResponseBytesDefault = Effect.succeed<number>(FIRECRAWL_MAX_RESPONSE_BYTES)

/** The largest answer kept, in bytes: a positive integer, {@link FIRECRAWL_MAX_RESPONSE_BYTES} when none is given. */
const MaxResponseBytes = S.Int.check(S.isGreaterThan(0)).pipe(
  S.withConstructorDefault(maxResponseBytesDefault),
  S.withDecodingDefaultTypeKey(maxResponseBytesDefault)
)

/**
 * Typed configuration for the Firecrawl driver: key, origin and response bound.
 *
 * **Details**
 *
 * The key is held as `Redacted` and only ever leaves as the bearer header; it is never logged or put on a span. A
 * missing origin or bound takes the package default.
 *
 * **Example** (Configuring a key with the defaults)
 *
 * ```ts
 * import * as Redacted from "effect/Redacted"
 * import { FirecrawlConfigInput } from "@beep/firecrawl/FirecrawlConfig"
 *
 * const config = FirecrawlConfigInput.make({ apiKey: Redacted.make("a key") })
 * config.apiUrl
 * // => "https://api.firecrawl.dev"
 * ```
 *
 * @see {@link FirecrawlConfigInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FirecrawlConfigInput extends S.Opaque<FirecrawlConfigInput, { readonly brand: unique symbol }>()(
  S.Struct({
    apiKey: S.String.pipe(
      S.RedactedFromValue,
      S.annotateKey({ description: "The Firecrawl API key, held redacted for the bearer header" })
    ),
    apiUrl: ApiUrl.pipe(S.annotateKey({ description: "The Firecrawl API origin; trailing slashes are dropped" })),
    maxResponseBytes: MaxResponseBytes.pipe(
      S.annotateKey({ description: "The largest scrape answer kept before its stream is cancelled" })
    )
  }).pipe(
    $I.annotate("FirecrawlConfigInput", {
      description: "Typed configuration for the Firecrawl driver: key, origin and response bound."
    })
  )
) {}

export declare namespace FirecrawlConfigInput {
  /**
   * Encoded representation of {@link FirecrawlConfigInput}.
   *
   * @see {@link FirecrawlConfigInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly apiKey: string
    readonly apiUrl?: string
    readonly maxResponseBytes?: number
  }
}

/**
 * Firecrawl origin and response bound for a layer whose key is resolved on first use.
 *
 * **Example** (Options with a smaller bound)
 *
 * ```ts
 * import { FirecrawlOptions } from "@beep/firecrawl/FirecrawlConfig"
 *
 * FirecrawlOptions.make({ maxResponseBytes: 1_000_000 }).apiUrl
 * // => "https://api.firecrawl.dev"
 * ```
 *
 * @see {@link FirecrawlOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class FirecrawlOptions extends S.Opaque<FirecrawlOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    apiUrl: ApiUrl.pipe(S.annotateKey({ description: "The Firecrawl API origin" })),
    maxResponseBytes: MaxResponseBytes.pipe(S.annotateKey({ description: "The largest scrape answer kept" }))
  }).pipe(
    $I.annotate("FirecrawlOptions", {
      description: "Firecrawl origin and response bound for a layer whose key is resolved on first use."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace FirecrawlOptions {
  /**
   * Encoded representation of {@link FirecrawlOptions}.
   *
   * @see {@link FirecrawlOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly apiUrl?: string
    readonly maxResponseBytes?: number
  }
}

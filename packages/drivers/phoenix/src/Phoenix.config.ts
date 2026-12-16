/**
 * What the Phoenix driver is built from: the Phoenix server's origin, its optional API key and extra headers.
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
 * The origin of a Phoenix server run on this machine, used when none is configured.
 *
 * **Example** (Reading the default origin)
 *
 * ```ts
 * import { PHOENIX_API_URL } from "@beep/phoenix/PhoenixConfig"
 *
 * PHOENIX_API_URL
 * // => "http://localhost:6006"
 * ```
 *
 * @category constants
 */
export const PHOENIX_API_URL = "http://localhost:6006" as const

/** An origin as the driver keeps it: a URL with no slash at its end. */
const NormalizedBaseUrl = S.String.check(
  S.makeFilter((value) => URLStr.is(value) && !Str.endsWith("/")(value), {
    description: "A Phoenix origin without trailing slashes.",
    expected: "a URL without a trailing slash",
    arbitraryConstraint: { patterns: [{ source: "^https://[a-z]{1,12}\\.example(?:/[a-z0-9]{1,12})?$", flags: "" }] }
  })
)

const baseUrlDefault = Effect.succeed<string>(PHOENIX_API_URL)
const headersDefault = Effect.succeed({})

/**
 * Typed configuration for the Phoenix driver: origin, API key and extra headers.
 *
 * **Details**
 *
 * The key is held as `Redacted` and only leaves as the bearer header. The origin's trailing slashes are dropped when
 * it is read, and a missing origin is a Phoenix server on this machine.
 *
 * **Example** (Configuring a remote server)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { PhoenixConfigInput } from "@beep/phoenix/PhoenixConfig"
 *
 * Effect.runSync(PhoenixConfigInput.decodeEffect({ baseUrl: "https://phoenix.example/" })).baseUrl
 * // => "https://phoenix.example"
 * ```
 *
 * @see {@link PhoenixConfigInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class PhoenixConfigInput extends S.Opaque<PhoenixConfigInput, { readonly brand: unique symbol }>()(
  S.Struct({
    apiKey: S.NonEmptyString.pipe(
      S.RedactedFromValue,
      S.annotateKey({ description: "The Phoenix API key, held redacted for the bearer header, when one is set" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    baseUrl: S.String.pipe(
      S.decodeTo(
        NormalizedBaseUrl,
        SchemaTransformation.transform({ decode: Str.replace(/\/+$/, ""), encode: identity })
      ),
      S.annotateKey({ description: "The Phoenix server's origin; trailing slashes are dropped" }),
      S.withConstructorDefault(baseUrlDefault),
      S.withDecodingDefaultTypeKey(baseUrlDefault)
    ),
    headers: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Additional HTTP headers sent with every Phoenix request" }),
      S.withConstructorDefault(headersDefault),
      S.withDecodingDefaultTypeKey(headersDefault)
    )
  }).pipe(
    $I.annotate("PhoenixConfigInput", {
      description: "Typed configuration for the Phoenix driver: origin, API key and extra headers."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace PhoenixConfigInput {
  /**
   * Encoded representation of {@link PhoenixConfigInput}.
   *
   * @see {@link PhoenixConfigInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly apiKey?: string
    readonly baseUrl?: string
    readonly headers?: { readonly [key: string]: string }
  }
}

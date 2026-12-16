/**
 * What the HubSpot driver is built from: the two API origins it talks to, the account a form is submitted under, the
 * private-app token, and the settings its layers accept.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import { URLStr } from "@beep/schema/URL"

import { $I } from "./internal/identity.ts"

/**
 * The origin of HubSpot's Forms API, used when none is configured.
 *
 * **Example** (Reading the default Forms origin)
 *
 * ```ts
 * import { HUBSPOT_FORMS_API_URL } from "@beep/hubspot/HubSpotConfig"
 *
 * HUBSPOT_FORMS_API_URL
 * // => "https://api.hsforms.com"
 * ```
 *
 * @category constants
 */
export const HUBSPOT_FORMS_API_URL = "https://api.hsforms.com" as const

/**
 * The origin of HubSpot's CRM API, used when none is configured.
 *
 * **Example** (Reading the default CRM origin)
 *
 * ```ts
 * import { HUBSPOT_CRM_API_URL } from "@beep/hubspot/HubSpotConfig"
 *
 * HUBSPOT_CRM_API_URL
 * // => "https://api.hubapi.com"
 * ```
 *
 * @category constants
 */
export const HUBSPOT_CRM_API_URL = "https://api.hubapi.com" as const

/**
 * An absolute URL the HubSpot driver sends to or reads back.
 *
 * **Example** (Checking a URL)
 *
 * ```ts
 * import { HubSpotUrl } from "@beep/hubspot/HubSpotConfig"
 *
 * HubSpotUrl.is("https://example.com/contact")
 * // => true
 * ```
 *
 * @see {@link HubSpotUrl.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const HubSpotUrl = S.String.check(
  S.makeFilter(URLStr.is, {
    description: "An absolute URL string.",
    expected: "an absolute URL",
    arbitraryConstraint: { patterns: [{ source: "^https://[a-z]{1,12}\\.example(?:/[a-z0-9]{1,12})?$", flags: "" }] }
  })
).pipe(
  withStatics((schema) => ({ is: S.is(schema) })),
  $I.annotate("HubSpotUrl", { description: "An absolute URL the HubSpot driver sends to or reads back." })
)

export type HubSpotUrl = typeof HubSpotUrl.Type

export declare namespace HubSpotUrl {
  /**
   * Encoded string for {@link HubSpotUrl}.
   *
   * @see {@link HubSpotUrl} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

/** An API origin as the driver keeps it: a URL with no slash at its end. */
const NormalizedBaseUrl = S.String.check(
  S.makeFilter((value) => URLStr.is(value) && !Str.endsWith("/")(value), {
    description: "A HubSpot API origin without trailing slashes.",
    expected: "a URL without a trailing slash",
    arbitraryConstraint: { patterns: [{ source: "^https://[a-z]{1,12}\\.example(?:/[a-z0-9]{1,12})?$", flags: "" }] }
  })
)

/**
 * A HubSpot API origin, its trailing slashes dropped when it is read.
 *
 * **Example** (Dropping a trailing slash)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { HubSpotBaseUrl } from "@beep/hubspot/HubSpotConfig"
 *
 * Effect.runSync(HubSpotBaseUrl.decodeEffect("https://api.hubapi.com/"))
 * // => "https://api.hubapi.com"
 * ```
 *
 * @see {@link HubSpotBaseUrl.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const HubSpotBaseUrl = S.String.pipe(
  S.decodeTo(NormalizedBaseUrl, SchemaTransformation.transform({ decode: Str.replace(/\/+$/, ""), encode: identity })),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })),
  $I.annotate("HubSpotBaseUrl", { description: "A HubSpot API origin, its trailing slashes dropped when it is read." })
)

export type HubSpotBaseUrl = typeof HubSpotBaseUrl.Type

export declare namespace HubSpotBaseUrl {
  /**
   * Encoded string for {@link HubSpotBaseUrl}.
   *
   * @see {@link HubSpotBaseUrl} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

/**
 * The HubSpot account a secure form submission is sent under.
 *
 * @see {@link HubSpotAccountId.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const HubSpotAccountId = S.NonEmptyString.pipe(
  $I.annotate("HubSpotAccountId", { description: "The HubSpot account a secure form submission is sent under." })
)

export type HubSpotAccountId = typeof HubSpotAccountId.Type

export declare namespace HubSpotAccountId {
  /**
   * Encoded string for {@link HubSpotAccountId}.
   *
   * @see {@link HubSpotAccountId} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = string
}

const crmApiUrlDefault = Effect.succeed<string>(HUBSPOT_CRM_API_URL)
const formsApiUrlDefault = Effect.succeed<string>(HUBSPOT_FORMS_API_URL)
const headersDefault = Effect.succeed({})

/**
 * Typed configuration for the HubSpot driver: account, token, origins and extra headers.
 *
 * **Details**
 *
 * The token is held as `Redacted` and only ever leaves as the bearer header. A missing origin takes the package
 * default; a layer built without an account fails with a `Config` error.
 *
 * **Example** (Configuring an account with the defaults)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { HubSpotConfigInput } from "@beep/hubspot/HubSpotConfig"
 *
 * const config = HubSpotConfigInput.make({ accountId: O.some("12345") })
 * config.formsApiUrl
 * // => "https://api.hsforms.com"
 * ```
 *
 * @see {@link HubSpotConfigInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class HubSpotConfigInput extends S.Opaque<HubSpotConfigInput, { readonly brand: unique symbol }>()(
  S.Struct({
    accountId: HubSpotAccountId.pipe(
      S.annotateKey({ description: "The account secure form submissions are sent under, when one is configured" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    accessToken: S.String.pipe(
      S.RedactedFromValue,
      S.annotateKey({ description: "The private-app access token, held redacted for the bearer header" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    crmApiUrl: HubSpotBaseUrl.pipe(
      S.annotateKey({ description: "The CRM API origin; trailing slashes are dropped" }),
      S.withConstructorDefault(crmApiUrlDefault),
      S.withDecodingDefaultTypeKey(crmApiUrlDefault)
    ),
    formsApiUrl: HubSpotBaseUrl.pipe(
      S.annotateKey({ description: "The Forms API origin; trailing slashes are dropped" }),
      S.withConstructorDefault(formsApiUrlDefault),
      S.withDecodingDefaultTypeKey(formsApiUrlDefault)
    ),
    headers: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Additional HTTP headers sent with every HubSpot request" }),
      S.withConstructorDefault(headersDefault),
      S.withDecodingDefaultTypeKey(headersDefault)
    )
  }).pipe(
    $I.annotate("HubSpotConfigInput", {
      description: "Typed configuration for the HubSpot driver: account, token, origins and extra headers."
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace HubSpotConfigInput {
  /**
   * Encoded representation of {@link HubSpotConfigInput}.
   *
   * @see {@link HubSpotConfigInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly accountId?: string
    readonly accessToken?: string
    readonly crmApiUrl?: string
    readonly formsApiUrl?: string
    readonly headers?: { readonly [key: string]: string }
  }
}

/**
 * Runtime configuration models and constants for the Microsoft 365 (Graph) driver.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { URLStr } from "@beep/schema/URL"

import { $I } from "./internal/identity.ts"

/**
 * Microsoft Graph base URL pinned to the stable `v1.0` endpoint.
 *
 * **Details**
 *
 * The driver never targets `beta` in product code (surface drift / no SLA).
 *
 * **Example** (Build Graph drives URL)
 *
 * ```ts
 * import { GRAPH_API_BASE_URL } from "@beep/m365/M365Config"
 *
 * const drivesUrl = new URL(`${GRAPH_API_BASE_URL}/me/drives`)
 * drivesUrl.pathname // => "/v1.0/me/drives"
 * ```
 *
 * @category constants
 */
export const GRAPH_API_BASE_URL = "https://graph.microsoft.com/v1.0"

/**
 * Default Microsoft identity platform authority host.
 *
 * **Example** (Build authority host URL)
 *
 * ```ts
 * import { DEFAULT_AUTHORITY_HOST } from "@beep/m365/M365Config"
 *
 * const authority = new URL(`${DEFAULT_AUTHORITY_HOST}/common`)
 * authority.hostname // => "login.microsoftonline.com"
 * ```
 *
 * @category constants
 */
export const DEFAULT_AUTHORITY_HOST = "https://login.microsoftonline.com"

/**
 * Default loopback redirect URI for the delegated authorization-code + PKCE flow.
 *
 * **Details**
 *
 * AAD allows any port for `http://localhost` / `http://127.0.0.1` loopback
 * redirects (RFC 8252); the host-owned interactive authorizer binds the port.
 *
 * **Example** (Parse default redirect URI)
 *
 * ```ts
 * import { DEFAULT_REDIRECT_URI } from "@beep/m365/M365Config"
 *
 * const redirect = new URL(DEFAULT_REDIRECT_URI)
 * redirect.protocol // => "http:"
 * ```
 *
 * @category constants
 */
export const DEFAULT_REDIRECT_URI = "http://localhost"

/**
 * Default throttle-retry budget honored on `429` / `503` responses.
 *
 * **Example** (Check retry budget threshold)
 *
 * ```ts
 * import { DEFAULT_MAX_RETRIES } from "@beep/m365/M365Config"
 *
 * const retryBudgetAllowsThrottleReplay = DEFAULT_MAX_RETRIES >= 3
 * retryBudgetAllowsThrottleReplay // => true
 * ```
 *
 * @category constants
 */
export const DEFAULT_MAX_RETRIES = 3

/**
 * Delegated Graph read scopes requested in v1.
 *
 * **Details**
 *
 * Least-privilege for read-only ingest; `offline_access` enables silent refresh.
 *
 * **Example** (Check Files.Read.All scope)
 *
 * ```ts
 * import { M365_READ_SCOPES } from "@beep/m365/M365Config"
 *
 * M365_READ_SCOPES.includes("Files.Read.All") // => true
 * ```
 *
 * @category constants
 */
export const M365_READ_SCOPES = [
  "offline_access",
  "User.Read",
  "Files.Read.All",
  "Sites.Read.All",
  "Mail.Read",
  "Calendars.Read"
] as const

/**
 * The approved delegated read scopes.
 *
 * **Details**
 *
 * Decoded delegated scopes; arbitrary and write scopes are rejected.
 *
 * **Example** (Check an approved scope)
 *
 * ```ts
 * import { M365DelegatedReadScope } from "@beep/m365/M365Config"
 * M365DelegatedReadScope.is["Mail.Read"]("Mail.Read") // => true
 * ```
 *
 * @see {@link M365DelegatedReadScope.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
// literal-case: Microsoft identity platform scope names, sent as written
export const M365DelegatedReadScope = LiteralKit([
  "offline_access",
  "User.Read",
  "Files.Read.All",
  "Sites.Read.All",
  "Mail.Read",
  "Calendars.Read"
]).pipe($I.annotate("M365DelegatedReadScope", { description: "The approved delegated read scopes." }))
export type M365DelegatedReadScope = typeof M365DelegatedReadScope.Type

export declare namespace M365DelegatedReadScope {
  /**
   * {@link M365DelegatedReadScope} as it is encoded.
   *
   * @see {@link M365DelegatedReadScope} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "offline_access"
    | "User.Read"
    | "Files.Read.All"
    | "Sites.Read.All"
    | "Mail.Read"
    | "Calendars.Read"
}

const normalizeBaseUrl = Str.replace(/\/+$/, "")
const makeNormalizedUrl = (value: string): URLStr => URLStr.make(normalizeBaseUrl(value))
const isNormalizedConfigUrl = (value: unknown): value is URLStr =>
  URLStr.is(value) && Str.Equivalence(normalizeBaseUrl(value), value)

const normalizedConfigUrlFilter = S.makeFilter(isNormalizedConfigUrl, {
  title: "M365 normalized configuration URL",
  description: "A valid Microsoft 365 configuration URL without trailing slash separators.",
  arbitraryConstraint: { patterns: [{ source: "^https://[a-z]{1,12}\\.example(?:/[a-z0-9]{1,12})?$", flags: "" }] }
})

const M365ConfigUrl = S.String.pipe(
  S.decodeTo(S.String.check(normalizedConfigUrlFilter), {
    decode: SchemaGetter.transform(normalizeBaseUrl),
    encode: SchemaGetter.transform(normalizeBaseUrl)
  }),
  $I.annotate("M365ConfigUrl", {
    description: "Normalized Microsoft 365 configuration URL with trailing slash separators removed."
  })
)

const m365ConfigInputGraphBaseUrlDefault = makeNormalizedUrl(GRAPH_API_BASE_URL)
const m365ConfigInputMaxRetriesDefault = S.Natural.make(DEFAULT_MAX_RETRIES)
const m365ConfigInputRedirectUriDefault = makeNormalizedUrl(DEFAULT_REDIRECT_URI)
const m365EndpointFields = {
  authority: S.OptionFromOptionalKey(M365ConfigUrl).pipe(S.withConstructorDefault(Effect.succeedNone)).annotateKey({
    description: "Full normalized authority URL; defaults to `${DEFAULT_AUTHORITY_HOST}/${tenantId}` when omitted."
  }),
  graphBaseUrl: M365ConfigUrl.pipe(
    S.withConstructorDefault(Effect.succeed(m365ConfigInputGraphBaseUrlDefault)),
    S.annotateKey({
      description: "Graph base URL override; defaults to the pinned v1.0 endpoint."
    }),
    S.withDecodingDefaultTypeKey(Effect.succeed(m365ConfigInputGraphBaseUrlDefault))
  ),
  maxRetries: S.Natural.pipe(
    S.withConstructorDefault(Effect.succeed(m365ConfigInputMaxRetriesDefault)),
    S.annotateKey({
      description: "Throttle-retry budget honored on 429/503; defaults to DEFAULT_MAX_RETRIES."
    }),
    S.withDecodingDefaultTypeKey(Effect.succeed(m365ConfigInputMaxRetriesDefault))
  )
}

/**
 * Runtime configuration accepted by the Microsoft 365 Graph driver layers.
 *
 * **Details**
 *
 * Public-client (delegated, auth-code + PKCE) configuration. `tenantId` and
 * `clientId` are not secrets; confidential credentials belong to the separate
 * app-only lane ({@link M365AppOnlyConfigInput}) and cannot be supplied here.
 * This is an application-boundary input the host constructs: constant-default
 * fields (`scopes`, `redirectUri`, `graphBaseUrl`, `maxRetries`) carry their
 * defaults in the schema, so the host may omit them and {@link resolveM365Config}
 * only derives `authority` and folds the genuinely-absent fields into `Option`.
 *
 * Requested `scopes` must belong to {@link M365DelegatedReadScope}
 * entry — read-only by construction.
 *
 * **Example** (Create minimal config input)
 *
 * ```ts
 * import { M365ConfigInput } from "@beep/m365/M365Config"
 *
 * const config = M365ConfigInput.make({
 *   tenantId: "common",
 *   clientId: "00000000-0000-0000-0000-000000000000"
 * })
 *
 * config.tenantId // => "common"
 * ```
 *
 * @see {@link M365ConfigInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ConfigInput extends S.Opaque<M365ConfigInput, { readonly brand: unique symbol }>()(
  S.Struct({
    tenantId: S.NonEmptyString.annotateKey({
      description: "Entra tenant id (a GUID, `common`, `organizations`, or `consumers`)."
    }),
    clientId: S.NonEmptyString.annotateKey({
      description: "Entra application (public client) id used for the delegated PKCE flow."
    }),
    ...m365EndpointFields,
    redirectUri: M365ConfigUrl.pipe(
      S.withConstructorDefault(Effect.succeed(m365ConfigInputRedirectUriDefault)),
      S.annotateKey({
        description: "Loopback redirect URI base for the interactive authorizer; defaults to http://localhost."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(m365ConfigInputRedirectUriDefault))
    ),
    scopes: S.Array(M365DelegatedReadScope).pipe(
      S.withConstructorDefault(Effect.succeed(M365_READ_SCOPES)),
      S.annotateKey({
        description: "Requested delegated scopes; defaults to M365_READ_SCOPES. Unapproved scopes are rejected."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(M365_READ_SCOPES))
    ),
    tokenCachePath: S.OptionFromOptionalKey(S.NonEmptyString)
      .pipe(S.withConstructorDefault(Effect.succeedNone))
      .annotateKey({
        description: "Filesystem path for the encrypted MSAL token cache; in-memory cache when omitted."
      })
  }).pipe(
    $I.annotate("M365ConfigInput", {
      description: "Runtime configuration accepted by the Microsoft 365 Graph driver layers."
    })
  )
) {
  /**
   * Decodes unknown input into an {@link M365ConfigInput}, with its defaults applied.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)

  /**
   * Guards whether an unknown value is an {@link M365ConfigInput}.
   *
   * @category predicates
   */
  static readonly is = S.is(this)
}

export declare namespace M365ConfigInput {
  /**
   * {@link M365ConfigInput} as it is encoded.
   *
   * @see {@link M365ConfigInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly tenantId: string
    readonly clientId: string
    readonly authority?: string
    readonly graphBaseUrl?: string
    readonly maxRetries?: number
    readonly redirectUri?: string
    readonly scopes?: ReadonlyArray<M365DelegatedReadScope.Encoded>
    readonly tokenCachePath?: string
  }
}

/**
 * Resolved Microsoft 365 driver configuration with defaults applied.
 *
 * **Details**
 *
 * Resolved Microsoft 365 configuration with defaults applied. Internal model shared by the auth and service layers;
 * absence is modeled as `Option`.
 *
 * **Example** (Resolve config with defaults)
 *
 * ```ts
 * import { M365ConfigInput, resolveM365Config } from "@beep/m365/M365Config"
 *
 * const resolved = resolveM365Config(
 *   M365ConfigInput.make({ tenantId: "common", clientId: "client-id" })
 * )
 *
 * resolved.graphBaseUrl // => "https://graph.microsoft.com/v1.0"
 * ```
 *
 * @see {@link ResolvedM365Config.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class ResolvedM365Config extends S.Opaque<ResolvedM365Config, { readonly brand: unique symbol }>()(
  S.Struct({
    tenantId: S.NonEmptyString.annotateKey({ description: "Resolved Entra tenant id." }),
    clientId: S.NonEmptyString.annotateKey({ description: "Resolved Entra public-client application id." }),
    authority: URLStr.annotateKey({ description: "Resolved normalized authority URL." }),
    scopes: S.Array(S.NonEmptyString).annotateKey({ description: "Resolved delegated read scopes." }),
    redirectUri: URLStr.annotateKey({ description: "Resolved normalized loopback redirect URI base." }),
    graphBaseUrl: URLStr.annotateKey({ description: "Resolved Graph base URL (normalized, no trailing slash)." }),
    maxRetries: S.Natural.annotateKey({ description: "Resolved throttle-retry budget." }),
    tokenCachePath: S.Option(S.NonEmptyString).annotateKey({
      description: "Resolved encrypted token-cache path, if persistence is configured."
    })
  }).pipe(
    $I.annotate("ResolvedM365Config", {
      description: "Resolved Microsoft 365 driver configuration with defaults applied."
    })
  )
) {}

export declare namespace ResolvedM365Config {
  /**
   * {@link ResolvedM365Config} as it is encoded.
   *
   * @see {@link ResolvedM365Config} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly tenantId: string
    readonly clientId: string
    readonly authority: string
    readonly scopes: ReadonlyArray<string>
    readonly redirectUri: string
    readonly graphBaseUrl: string
    readonly maxRetries: number
    readonly tokenCachePath: O.Option<string>
  }
}

/**
 * Apply defaults to {@link M365ConfigInput}, producing a {@link ResolvedM365Config}.
 *
 * **Example** (Apply config defaults)
 *
 * ```ts
 * import { M365ConfigInput, resolveM365Config } from "@beep/m365/M365Config"
 *
 * const resolved = resolveM365Config(
 *   M365ConfigInput.make({ tenantId: "common", clientId: "client-id" })
 * )
 *
 * resolved.graphBaseUrl // => "https://graph.microsoft.com/v1.0"
 * ```
 *
 * @category constructors
 */
export const resolveM365Config = (input: M365ConfigInput): ResolvedM365Config =>
  ResolvedM365Config.make({
    tenantId: input.tenantId,
    clientId: input.clientId,
    authority: O.match(input.authority, {
      onNone: () => makeNormalizedUrl(`${DEFAULT_AUTHORITY_HOST}/${input.tenantId}`),
      onSome: makeNormalizedUrl
    }),
    scopes: input.scopes,
    redirectUri: makeNormalizedUrl(input.redirectUri),
    graphBaseUrl: makeNormalizedUrl(input.graphBaseUrl),
    maxRetries: input.maxRetries,
    tokenCachePath: input.tokenCachePath
  })

/**
 * Certificate credential for the Microsoft 365 app-only lane.
 *
 * **Details**
 *
 * `thumbprintSha256` is the hex SHA-256 thumbprint of the certificate uploaded
 * to the Entra app registration; `privateKey` is its PEM private key, resolved
 * at runtime from a protected store and never written to configuration files.
 *
 * **Example** (Make certificate credential)
 *
 * ```ts
 * import { M365CertificateCredential } from "@beep/m365/M365Config"
 * import * as Redacted from "effect/Redacted";
 * const credential = M365CertificateCredential.make({
 *   privateKey: Redacted.make("pem-private-key-from-a-protected-store"),
 *   thumbprintSha256: "AB12"
 * })
 * credential._tag // => "M365CertificateCredential"
 * ```
 *
 * @see {@link M365CertificateCredential.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365CertificateCredential extends S.Opaque<M365CertificateCredential, { readonly brand: unique symbol }>()(
  S.TaggedStruct("M365CertificateCredential", {
    privateKey: S.NonEmptyString.pipe(
      S.RedactedFromValue,
      S.annotateKey({ description: "PEM private key of the registered certificate; redacted." })
    ),
    thumbprintSha256: S.NonEmptyString.annotateKey({
      description: "Hex SHA-256 thumbprint of the registered certificate."
    })
  }).pipe(
    $I.annotate("M365CertificateCredential", {
      description: "Certificate credential for the Microsoft 365 app-only lane."
    })
  )
) {}

export declare namespace M365CertificateCredential {
  /**
   * {@link M365CertificateCredential} as it is encoded.
   *
   * @see {@link M365CertificateCredential} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "M365CertificateCredential"
    readonly privateKey: string
    readonly thumbprintSha256: string
  }
}

/**
 * Client-secret credential for the Microsoft 365 app-only lane (dev/test fallback).
 *
 * **Gotchas**
 *
 * Microsoft discourages client secrets for production daemons. Use
 * {@link M365CertificateCredential} for any unattended service.
 *
 * **Example** (Make client-secret credential)
 *
 * ```ts
 * import { M365ClientSecretCredential } from "@beep/m365/M365Config"
 * import * as Redacted from "effect/Redacted";
 * const credential = M365ClientSecretCredential.make({ clientSecret: Redacted.make("dev-secret") })
 * credential._tag // => "M365ClientSecretCredential"
 * ```
 *
 * @see {@link M365ClientSecretCredential.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365ClientSecretCredential extends S.Opaque<
  M365ClientSecretCredential,
  { readonly brand: unique symbol }
>()(
  S.TaggedStruct("M365ClientSecretCredential", {
    clientSecret: S.NonEmptyString.pipe(
      S.RedactedFromValue,
      S.annotateKey({ description: "Entra client secret; redacted. Dev/test fallback only." })
    )
  }).pipe(
    $I.annotate("M365ClientSecretCredential", {
      description: "Client-secret credential for the Microsoft 365 app-only lane (dev/test fallback)."
    })
  )
) {}

export declare namespace M365ClientSecretCredential {
  /**
   * {@link M365ClientSecretCredential} as it is encoded.
   *
   * @see {@link M365ClientSecretCredential} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "M365ClientSecretCredential"
    readonly clientSecret: string
  }
}

/**
 * Credential accepted by the Microsoft 365 app-only lane; the certificate is primary.
 *
 * @see {@link M365AppOnlyCredential.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const M365AppOnlyCredential = S.Union([M365CertificateCredential, M365ClientSecretCredential]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("M365AppOnlyCredential", {
    description: "Credential accepted by the Microsoft 365 app-only lane; the certificate is primary."
  })
)

export type M365AppOnlyCredential = typeof M365AppOnlyCredential.Type

export declare namespace M365AppOnlyCredential {
  /**
   * {@link M365AppOnlyCredential} as it is encoded.
   *
   * @see {@link M365AppOnlyCredential} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = M365CertificateCredential.Encoded | M365ClientSecretCredential.Encoded
}

/**
 * Runtime configuration for the Microsoft 365 app-only (confidential client) lane.
 *
 * **Details**
 *
 * The lane has no scopes, redirect URI or user token cache: it always requests
 * the Graph `/.default` scope with the client-credentials grant, and what it
 * may reach is decided by the role assignments on the service principal. It
 * can never call `/me` routes, so every mailbox verb needs a `userId`.
 *
 * **Example** (Create app-only config input)
 *
 * ```ts
 * import { M365AppOnlyConfigInput, M365CertificateCredential } from "@beep/m365/M365Config"
 * import * as Redacted from "effect/Redacted";
 * const config = M365AppOnlyConfigInput.make({
 *   clientId: "00000000-0000-0000-0000-000000000000",
 *   credential: M365CertificateCredential.make({
 *     privateKey: Redacted.make("pem-private-key-from-a-protected-store"),
 *     thumbprintSha256: "AB12"
 *   }),
 *   tenantId: "11111111-1111-1111-1111-111111111111"
 * })
 *
 * config.maxRetries // => 3
 * ```
 *
 * @see {@link M365AppOnlyConfigInput.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365AppOnlyConfigInput extends S.Opaque<M365AppOnlyConfigInput, { readonly brand: unique symbol }>()(
  S.Struct({
    tenantId: S.NonEmptyString.annotateKey({
      description: "Entra tenant id (a GUID or verified domain); multi-tenant aliases are not valid for app-only."
    }),
    clientId: S.NonEmptyString.annotateKey({
      description: "Entra application (confidential client) id."
    }),
    credential: M365AppOnlyCredential.annotateKey({
      description: "Certificate (production) or client-secret (dev/test) credential."
    }),
    ...m365EndpointFields
  }).pipe(
    $I.annotate("M365AppOnlyConfigInput", {
      description: "Runtime configuration for the Microsoft 365 app-only (confidential client) lane."
    })
  )
) {}

export declare namespace M365AppOnlyConfigInput {
  /**
   * {@link M365AppOnlyConfigInput} as it is encoded.
   *
   * @see {@link M365AppOnlyConfigInput} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly tenantId: string
    readonly clientId: string
    readonly credential: M365AppOnlyCredential.Encoded
    readonly authority?: string
    readonly graphBaseUrl?: string
    readonly maxRetries?: number
  }
}

/**
 * Resolve the authority URL of an {@link M365AppOnlyConfigInput}.
 *
 * **Example** (Default authority)
 *
 * ```ts
 * import { M365AppOnlyConfigInput, M365ClientSecretCredential, resolveM365AppOnlyAuthority } from "@beep/m365/M365Config"
 * import * as Redacted from "effect/Redacted";
 * const authority = resolveM365AppOnlyAuthority(
 *   M365AppOnlyConfigInput.make({
 *     clientId: "client-id",
 *     credential: M365ClientSecretCredential.make({ clientSecret: Redacted.make("dev-secret") }),
 *     tenantId: "tenant-id"
 *   })
 * )
 *
 * authority // => "https://login.microsoftonline.com/tenant-id"
 * ```
 *
 * @category constructors
 */
export const resolveM365AppOnlyAuthority = (input: M365AppOnlyConfigInput): URLStr =>
  O.match(input.authority, {
    onNone: () => makeNormalizedUrl(`${DEFAULT_AUTHORITY_HOST}/${input.tenantId}`),
    onSome: makeNormalizedUrl
  })

/**
 * The single scope the app-only lane requests: the `/.default` scope of the
 * configured Graph origin.
 *
 * **Example** (Default Graph scope)
 *
 * ```ts
 * import { m365AppOnlyScope } from "@beep/m365/M365Config"
 *
 * m365AppOnlyScope("https://graph.microsoft.com/v1.0") // => "https://graph.microsoft.com/.default"
 * ```
 *
 * @category constructors
 */
export const m365AppOnlyScope = (graphBaseUrl: string): string => `${new URL(graphBaseUrl).origin}/.default`

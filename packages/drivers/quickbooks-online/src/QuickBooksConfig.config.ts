/**
 * Environment endpoints, OAuth discovery URLs, minor version defaults and connection models for QuickBooks Online.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "./internal/identity.ts"

/**
 * Default QuickBooks Online Accounting API minor version pinned by this driver.
 *
 * @category constants
 */
export const DEFAULT_MINOR_VERSION = 75

/**
 * Intuit OAuth 2.0 scope for QuickBooks Online Accounting API access.
 *
 * @category constants
 */
export const QUICKBOOKS_ACCOUNTING_SCOPE = "com.intuit.quickbooks.accounting"

/**
 * Intuit OAuth 2.0 authorization endpoint from the pinned discovery document.
 *
 * @category constants
 */
export const INTUIT_AUTHORIZATION_ENDPOINT = "https://appcenter.intuit.com/connect/oauth2"

/**
 * Intuit OAuth 2.0 token exchange and refresh endpoint from the pinned discovery document.
 *
 * @category constants
 */
export const INTUIT_TOKEN_ENDPOINT = "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer"

/**
 * Intuit OAuth 2.0 token revocation endpoint from the pinned discovery document.
 *
 * @category constants
 */
export const INTUIT_REVOCATION_ENDPOINT = "https://developer.api.intuit.com/v2/oauth2/tokens/revoke"

/**
 * Base URL for Intuit QuickBooks Online sandbox accounting API requests.
 *
 * @category constants
 */
export const SANDBOX_API_BASE_URL = "https://sandbox-quickbooks.api.intuit.com"

/**
 * Base URL for Intuit QuickBooks Online production accounting API requests.
 *
 * @category constants
 */
export const PRODUCTION_API_BASE_URL = "https://quickbooks.api.intuit.com"

/**
 * QuickBooks Online target environment
 *
 * @see {@link QuickBooksEnvironment.Encoded} for the input alternatives `"Sandbox"` and `"Production"`
 * @category models
 */
export const QuickBooksEnvironment = LiteralKit(["Sandbox", "Production"]).pipe(
  $I.annotate("QuickBooksEnvironment", { description: "QuickBooks Online target environment" }),
  withStatics((schema) => ({
    baseUrlOf: (environment: "Sandbox" | "Production"): string =>
      schema.match(environment, {
        Sandbox: () => SANDBOX_API_BASE_URL,
        Production: () => PRODUCTION_API_BASE_URL
      })
  }))
)

export type QuickBooksEnvironment = typeof QuickBooksEnvironment.Type

export declare namespace QuickBooksEnvironment {
  /**
   * Encoded QuickBooks Online target environment.
   *
   * @see {@link QuickBooksEnvironment} for the schema that distinguishes the cases `"Sandbox"` and `"Production"`
   * @category models
   */
  export type Encoded = "Sandbox" | "Production"
}

/**
 * QuickBooks Online company realm identifier
 *
 * @see {@link RealmId.Encoded} for the realm id supplied as a string
 * @category models
 */
export const RealmId = S.String.check(S.isPattern(/^[0-9]{1,32}$/)).pipe(
  S.brand("RealmId"),
  $I.annotate("RealmId", { description: "QuickBooks Online company realm identifier" }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    is: S.is(schema)
  }))
)

export type RealmId = typeof RealmId.Type

export declare namespace RealmId {
  /**
   * Numeric QuickBooks Online realm identifier text.
   *
   * @see {@link RealmId} for the schema that checks the realm id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Caller tenant identifier isolating stored connections
 *
 * @see {@link TenantId.Encoded} for the tenant id supplied as a string
 * @category models
 */
export const TenantId = S.String.check(S.isMinLength(1), S.isMaxLength(128), S.isPattern(/^\S+$/)).pipe(
  S.brand("TenantId"),
  $I.annotate("TenantId", { description: "Caller tenant identifier isolating stored connections" }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    is: S.is(schema)
  }))
)

export type TenantId = typeof TenantId.Type

export declare namespace TenantId {
  /**
   * Encoded caller tenant identifier.
   *
   * @see {@link TenantId} for the schema that checks the tenant id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * QuickBooks Online Accounting API minor version number
 *
 * @see {@link MinorVersion.Encoded} for the minor version supplied as a number
 * @category models
 */
export const MinorVersion = S.Int.check(S.isBetween({ minimum: 75, maximum: 999 })).pipe(
  $I.annotate("MinorVersion", { description: "QuickBooks Online Accounting API minor version number" }),
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    default: DEFAULT_MINOR_VERSION
  }))
)

export type MinorVersion = typeof MinorVersion.Type

export declare namespace MinorVersion {
  /**
   * Encoded QuickBooks Online minor version integer.
   *
   * @see {@link MinorVersion} for the schema that checks the minor version supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * QuickBooks Online optimistic-concurrency version counter (`SyncToken`), non-secret revision marker
 *
 * @see {@link SyncRevision.Encoded} for the sync revision supplied as a string
 * @category models
 */
export const SyncRevision = S.NonEmptyString.pipe(
  $I.annotate("SyncRevision", {
    description: "QuickBooks Online optimistic-concurrency version counter (`SyncToken`), non-secret revision marker"
  })
)

export type SyncRevision = typeof SyncRevision.Type

export declare namespace SyncRevision {
  /**
   * Encoded QuickBooks Online optimistic-concurrency version counter.
   *
   * @see {@link SyncRevision} for the schema that checks the sync revision supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Lifecycle state of an authorized QuickBooks Online connection
 *
 * @see {@link ConnectionStatus.Encoded} for the input alternatives including `"Active"` and `"ReconnectRequired"`
 * @category models
 */
export const ConnectionStatus = LiteralKit(["Active", "ReconnectRequired", "Revoked"]).pipe(
  $I.annotate("ConnectionStatus", { description: "Lifecycle state of an authorized QuickBooks Online connection" })
)

export type ConnectionStatus = typeof ConnectionStatus.Type

export declare namespace ConnectionStatus {
  /**
   * Encoded connection status literal.
   *
   * @see {@link ConnectionStatus} for the schema that distinguishes the cases including `"Active"` and `"ReconnectRequired"`
   * @category models
   */
  export type Encoded = "Active" | "ReconnectRequired" | "Revoked"
}

/**
 * Composite key isolating a connection by environment, tenant and realm
 *
 * @see {@link ConnectionKey.Encoded} for fields such as `environment` and `tenantId`
 * @category models
 */
export class ConnectionKey extends S.Opaque<ConnectionKey, { readonly brand: unique symbol }>()(
  S.Struct({
    environment: QuickBooksEnvironment.pipe(
      S.annotateKey({ description: "QuickBooks Online environment that owns this connection" })
    ),
    tenantId: TenantId.pipe(S.annotateKey({ description: "Tenant identifier that owns this connection" })),
    realmId: RealmId.pipe(S.annotateKey({ description: "QuickBooks Online company realm identifier" }))
  }).pipe(
    $I.annotate("ConnectionKey", {
      description: "Composite key isolating a connection by environment, tenant and realm"
    })
  )
) {
  static readonly storageKeyOf = (key: ConnectionKey): string => `${key.environment}:${key.tenantId}:${key.realmId}`
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace ConnectionKey {
  /**
   * Encoded connection isolation key.
   *
   * @see {@link ConnectionKey} for the schema that checks fields such as `environment` and `tenantId`
   * @category models
   */
  export interface Encoded {
    readonly environment: QuickBooksEnvironment.Encoded
    readonly tenantId: TenantId.Encoded
    readonly realmId: RealmId.Encoded
  }
}

const defaultMinorVersionEffect = Effect.succeed(DEFAULT_MINOR_VERSION)
const defaultAuthEndpointEffect = Effect.succeed(INTUIT_AUTHORIZATION_ENDPOINT)
const defaultTokenEndpointEffect = Effect.succeed(INTUIT_TOKEN_ENDPOINT)
const defaultRevocationEndpointEffect = Effect.succeed(INTUIT_REVOCATION_ENDPOINT)
const defaultScopesEffect = Effect.succeed<ReadonlyArray<string>>([QUICKBOOKS_ACCOUNTING_SCOPE])
const defaultRefreshMarginSecondsEffect = Effect.succeed(120)

/**
 * OAuth 2.0 application configuration for QuickBooks Online
 *
 * @see {@link QuickBooksOAuthConfig.Encoded} for fields such as `environment` and `clientId`
 * @category models
 */
export class QuickBooksOAuthConfig extends S.Opaque<QuickBooksOAuthConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    environment: QuickBooksEnvironment.pipe(S.annotateKey({ description: "Target QuickBooks Online environment" })),
    clientId: S.Redacted(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Intuit OAuth client identifier, redacted in memory" })
    ),
    clientSecret: S.Redacted(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Intuit OAuth client secret, redacted in memory" })
    ),
    redirectUri: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Registered OAuth redirect URI configured on the Intuit app" })
    ),
    scopes: S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "One OAuth scope string" }))).pipe(
      S.annotateKey({ description: "OAuth scopes requested during authorization" }),
      S.withConstructorDefault(defaultScopesEffect),
      S.withDecodingDefaultTypeKey(defaultScopesEffect)
    ),
    authorizationEndpoint: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Intuit OAuth authorization endpoint URL" }),
      S.withConstructorDefault(defaultAuthEndpointEffect),
      S.withDecodingDefaultTypeKey(defaultAuthEndpointEffect)
    ),
    tokenEndpoint: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Intuit OAuth token exchange and refresh endpoint URL" }),
      S.withConstructorDefault(defaultTokenEndpointEffect),
      S.withDecodingDefaultTypeKey(defaultTokenEndpointEffect)
    ),
    revocationEndpoint: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Intuit OAuth token revocation endpoint URL" }),
      S.withConstructorDefault(defaultRevocationEndpointEffect),
      S.withDecodingDefaultTypeKey(defaultRevocationEndpointEffect)
    ),
    refreshMarginSeconds: S.Int.check(S.isBetween({ minimum: 0, maximum: 1800 })).pipe(
      S.annotateKey({ description: "Seconds before access token expiry when proactive refresh runs" }),
      S.withConstructorDefault(defaultRefreshMarginSecondsEffect),
      S.withDecodingDefaultTypeKey(defaultRefreshMarginSecondsEffect)
    )
  }).pipe(
    $I.annotate("QuickBooksOAuthConfig", { description: "OAuth 2.0 application configuration for QuickBooks Online" })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace QuickBooksOAuthConfig {
  /**
   * Encoded OAuth 2.0 application configuration.
   *
   * @see {@link QuickBooksOAuthConfig} for the schema that checks fields such as `environment` and `clientId`
   * @category models
   */
  export interface Encoded {
    readonly environment: QuickBooksEnvironment.Encoded
    readonly clientId: Redacted.Redacted<string>
    readonly clientSecret: Redacted.Redacted<string>
    readonly redirectUri: string
    readonly scopes?: ReadonlyArray<string>
    readonly authorizationEndpoint?: string
    readonly tokenEndpoint?: string
    readonly revocationEndpoint?: string
    readonly refreshMarginSeconds?: number
  }
}

const defaultStatusEffect = Effect.succeed<ConnectionStatus>(ConnectionStatus.Enum.Active)
const defaultVersionEffect = Effect.succeed(1)

/**
 * Stored QuickBooks Online OAuth token pair and metadata for one environment, tenant and realm
 *
 * @see {@link QuickBooksConnection.Encoded} for fields such as `key` and `accessToken`
 * @category models
 */
export class QuickBooksConnection extends S.Opaque<QuickBooksConnection, { readonly brand: unique symbol }>()(
  S.Struct({
    key: ConnectionKey.pipe(S.annotateKey({ description: "Environment, tenant and realm isolation key" })),
    accessToken: S.Redacted(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Current redacted OAuth access token" })
    ),
    refreshToken: S.Redacted(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Current redacted OAuth refresh token" })
    ),
    accessTokenExpiresAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "UTC timestamp when the access token expires" })
    ),
    refreshTokenExpiresAt: S.DateTimeUtcFromString.pipe(
      S.annotateKey({ description: "UTC timestamp when the refresh token expires" })
    ),
    scopes: S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "One granted OAuth scope" }))).pipe(
      S.annotateKey({ description: "Granted OAuth scopes on this connection" }),
      S.withConstructorDefault(defaultScopesEffect),
      S.withDecodingDefaultTypeKey(defaultScopesEffect)
    ),
    status: ConnectionStatus.pipe(
      S.annotateKey({ description: "Current lifecycle state of the connection" }),
      S.withConstructorDefault(defaultStatusEffect),
      S.withDecodingDefaultTypeKey(defaultStatusEffect)
    ),
    version: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "Monotonic storage revision for atomic token rotation" }),
      S.withConstructorDefault(defaultVersionEffect),
      S.withDecodingDefaultTypeKey(defaultVersionEffect)
    ),
    apiBaseUrl: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Optional explicit API base URL override" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    minorVersion: MinorVersion.pipe(
      S.annotateKey({ description: "Accounting API minor version sent with requests" }),
      S.withConstructorDefault(defaultMinorVersionEffect),
      S.withDecodingDefaultTypeKey(defaultMinorVersionEffect)
    )
  }).pipe(
    $I.annotate("QuickBooksConnection", {
      description: "Stored QuickBooks Online OAuth token pair and metadata for one environment, tenant and realm"
    })
  )
) {
  static readonly resolvedBaseUrl = (connection: QuickBooksConnection): string =>
    O.isSome(connection.apiBaseUrl)
      ? connection.apiBaseUrl.value
      : QuickBooksEnvironment.baseUrlOf(connection.key.environment)

  static readonly isAccessTokenExpiredAt = (input: {
    readonly connection: QuickBooksConnection
    readonly now: DateTime.Utc
    readonly marginSeconds: number
  }): boolean => {
    const threshold = DateTime.add(input.now, { seconds: input.marginSeconds })
    return DateTime.isGreaterThanOrEqualTo(threshold, input.connection.accessTokenExpiresAt)
  }

  static readonly isRefreshTokenExpiredAt = (input: {
    readonly connection: QuickBooksConnection
    readonly now: DateTime.Utc
  }): boolean => DateTime.isGreaterThanOrEqualTo(input.now, input.connection.refreshTokenExpiresAt)

  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace QuickBooksConnection {
  /**
   * Encoded stored QuickBooks Online connection.
   *
   * @see {@link QuickBooksConnection} for the schema that checks fields such as `key` and `accessToken`
   * @category models
   */
  export interface Encoded {
    readonly key: ConnectionKey.Encoded
    readonly accessToken: Redacted.Redacted<string>
    readonly refreshToken: Redacted.Redacted<string>
    readonly accessTokenExpiresAt: string
    readonly refreshTokenExpiresAt: string
    readonly scopes?: ReadonlyArray<string>
    readonly status?: ConnectionStatus.Encoded
    readonly version?: number
    readonly apiBaseUrl?: string
    readonly minorVersion?: MinorVersion.Encoded
  }
}

/**
 * Resolved per-request QuickBooks Online credentials materialized on the calling fiber
 *
 * @see {@link ResolvedCredentials.Encoded} for fields such as `environment` and `tenantId`
 * @category models
 */
export class ResolvedCredentials extends S.Opaque<ResolvedCredentials, { readonly brand: unique symbol }>()(
  S.Struct({
    environment: QuickBooksEnvironment.pipe(S.annotateKey({ description: "Target QuickBooks Online environment" })),
    tenantId: TenantId.pipe(S.annotateKey({ description: "Tenant identifier owning the request" })),
    realmId: RealmId.pipe(S.annotateKey({ description: "QuickBooks Online company realm identifier" })),
    accessToken: S.Redacted(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Redacted bearer access token for the request" })
    ),
    apiBaseUrl: S.NonEmptyString.pipe(S.annotateKey({ description: "Resolved Intuit Accounting API base URL" })),
    minorVersion: MinorVersion.pipe(
      S.annotateKey({ description: "Minor version query parameter for the request" }),
      S.withConstructorDefault(defaultMinorVersionEffect),
      S.withDecodingDefaultTypeKey(defaultMinorVersionEffect)
    )
  }).pipe(
    $I.annotate("ResolvedCredentials", {
      description: "Resolved per-request QuickBooks Online credentials materialized on the calling fiber"
    })
  )
) {
  static readonly fromConnection = (connection: QuickBooksConnection): ResolvedCredentials =>
    ResolvedCredentials.make({
      environment: connection.key.environment,
      tenantId: connection.key.tenantId,
      realmId: connection.key.realmId,
      accessToken: connection.accessToken,
      apiBaseUrl: QuickBooksConnection.resolvedBaseUrl(connection),
      minorVersion: connection.minorVersion
    })
}

export declare namespace ResolvedCredentials {
  /**
   * Encoded resolved per-request credentials.
   *
   * @see {@link ResolvedCredentials} for the schema that checks fields such as `environment` and `tenantId`
   * @category models
   */
  export interface Encoded {
    readonly environment: QuickBooksEnvironment.Encoded
    readonly tenantId: TenantId.Encoded
    readonly realmId: RealmId.Encoded
    readonly accessToken: Redacted.Redacted<string>
    readonly apiBaseUrl: string
    readonly minorVersion?: MinorVersion.Encoded
  }
}

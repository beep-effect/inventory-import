/**
 * Intuit OAuth 2.0 authorization, callback validation, code exchange, coordinated concurrent refresh with token rotation, and revocation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Base64Url from "effect/encoding/Base64Url"
import * as Headers from "effect/http/Headers"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as UrlParams from "effect/http/UrlParams"

import { withJsonText } from "@beep/schema/Wire"

import {
  ConnectionKey,
  ConnectionStatus,
  QuickBooksConnection,
  QuickBooksEnvironment,
  QuickBooksOAuthConfig,
  RealmId,
  ResolvedCredentials,
  TenantId
} from "./QuickBooksConfig.config.ts"
import type { QuickBooksCredentialsShape } from "./QuickBooksCredentials.service.ts"
import {
  CompareAndSwapResult,
  QuickBooksConnectionStore,
  QuickBooksCredentials
} from "./QuickBooksCredentials.service.ts"
import {
  OAuthFailureKind,
  QuickBooksOAuthError,
  QuickBooksReconnectRequired,
  ReconnectReason
} from "./QuickBooksError.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * Stored one-use OAuth authorization state bound to tenant, environment and redirect URI
 *
 * @see {@link OAuthStateRecord.Encoded} for fields such as `state` and `environment`
 * @category models
 */
export class OAuthStateRecord extends S.Opaque<OAuthStateRecord, { readonly brand: unique symbol }>()(
  S.Struct({
    state: S.NonEmptyString.pipe(S.annotateKey({ description: "Cryptographically random one-use OAuth state token" })),
    environment: QuickBooksEnvironment.pipe(
      S.annotateKey({ description: "Environment initiated for this authorization" })
    ),
    tenantId: TenantId.pipe(S.annotateKey({ description: "Tenant identifier bound to this authorization flow" })),
    redirectUri: S.NonEmptyString.pipe(S.annotateKey({ description: "Registered redirect URI bound to this flow" })),
    scopes: S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "One requested scope" }))).pipe(
      S.annotateKey({ description: "Scopes requested for this authorization" })
    ),
    expiresAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "UTC expiry timestamp of the state token" })),
    consumed: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the state has already been consumed to reject replay" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    )
  }).pipe(
    $I.annotate("OAuthStateRecord", {
      description: "Stored one-use OAuth authorization state bound to tenant, environment and redirect URI"
    })
  )
) {}

export declare namespace OAuthStateRecord {
  /**
   * Encoded one-use OAuth state record.
   *
   * @see {@link OAuthStateRecord} for the schema that checks fields such as `state` and `environment`
   * @category models
   */
  export interface Encoded {
    readonly state: string
    readonly environment: QuickBooksEnvironment.Encoded
    readonly tenantId: TenantId.Encoded
    readonly redirectUri: string
    readonly scopes: ReadonlyArray<string>
    readonly expiresAt: string
    readonly consumed?: boolean
  }
}

/**
 * Authorization start response containing the consent URL and bound one-use state
 *
 * @see {@link AuthorizationStart.Encoded} for fields such as `authorizationUrl` and `state`
 * @category models
 */
export class AuthorizationStart extends S.Opaque<AuthorizationStart, { readonly brand: unique symbol }>()(
  S.Struct({
    authorizationUrl: S.NonEmptyString.pipe(
      S.annotateKey({ description: "Intuit OAuth 2.0 consent URL to redirect the user to" })
    ),
    state: S.NonEmptyString.pipe(
      S.annotateKey({ description: "One-use state parameter bound to tenant and redirect URI" })
    ),
    expiresAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "UTC timestamp when the state expires" }))
  }).pipe(
    $I.annotate("AuthorizationStart", {
      description: "Authorization start response containing the consent URL and bound one-use state"
    })
  )
) {}

export declare namespace AuthorizationStart {
  /**
   * Encoded authorization start payload.
   *
   * @see {@link AuthorizationStart} for the schema that checks fields such as `authorizationUrl` and `state`
   * @category models
   */
  export interface Encoded {
    readonly authorizationUrl: string
    readonly state: string
    readonly expiresAt: string
  }
}

/**
 * Raw query parameters received on the OAuth 2.0 callback redirect URI
 *
 * @see {@link OAuthCallbackParams.Encoded} for fields such as `state` and `code`
 * @category models
 */
export class OAuthCallbackParams extends S.Opaque<OAuthCallbackParams, { readonly brand: unique symbol }>()(
  S.Struct({
    state: S.String.pipe(
      S.annotateKey({ description: "State value echoed by Intuit on the callback redirect" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    code: S.Redacted(S.NonEmptyString).pipe(
      S.annotateKey({ description: "Redacted authorization code returned by Intuit on consent" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    realmId: S.String.pipe(
      S.annotateKey({ description: "Authorized company realmId query parameter returned by Intuit" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    error: S.String.pipe(
      S.annotateKey({ description: "OAuth error code such as access_denied when the user refuses consent" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    errorDescription: S.String.pipe(
      S.annotateKey({ description: "Optional OAuth error description from Intuit" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("OAuthCallbackParams", {
      description: "Raw query parameters received on the OAuth 2.0 callback redirect URI"
    })
  )
) {}

export declare namespace OAuthCallbackParams {
  /**
   * Encoded callback parameters.
   *
   * @see {@link OAuthCallbackParams} for the schema that checks fields such as `state` and `code`
   * @category models
   */
  export interface Encoded {
    readonly state?: string
    readonly code?: Redacted.Redacted<string>
    readonly realmId?: string
    readonly error?: string
    readonly errorDescription?: string
  }
}

/**
 * Validated OAuth callback carrying the redacted authorization code and verified tenant, realm and redirect binding
 *
 * @see {@link VerifiedCallback.Encoded} for fields such as `environment` and `tenantId`
 * @category models
 */
export class VerifiedCallback extends S.Opaque<VerifiedCallback, { readonly brand: unique symbol }>()(
  S.Struct({
    environment: QuickBooksEnvironment.pipe(S.annotateKey({ description: "Target QuickBooks Online environment" })),
    tenantId: TenantId.pipe(S.annotateKey({ description: "Verified tenant identifier from the bound state" })),
    realmId: RealmId.pipe(S.annotateKey({ description: "Verified numeric company realmId" })),
    redirectUri: S.NonEmptyString.pipe(S.annotateKey({ description: "Verified redirect URI bound to the state" })),
    scopes: S.Array(S.NonEmptyString.pipe(S.annotateKey({ description: "One granted scope" }))).pipe(
      S.annotateKey({ description: "Scopes bound to the authorization request" })
    ),
    code: S.Redacted(S.NonEmptyString).pipe(S.annotateKey({ description: "Redacted single-use authorization code" }))
  }).pipe(
    $I.annotate("VerifiedCallback", {
      description:
        "Validated OAuth callback carrying the redacted authorization code and verified tenant, realm and redirect binding"
    })
  )
) {}

export declare namespace VerifiedCallback {
  /**
   * Encoded verified callback payload.
   *
   * @see {@link VerifiedCallback} for the schema that checks fields such as `environment` and `tenantId`
   * @category models
   */
  export interface Encoded {
    readonly environment: QuickBooksEnvironment.Encoded
    readonly tenantId: TenantId.Encoded
    readonly realmId: RealmId.Encoded
    readonly redirectUri: string
    readonly scopes: ReadonlyArray<string>
    readonly code: Redacted.Redacted<string>
  }
}

/**
 * Outcome of consuming a one-use OAuth state record
 *
 * @see {@link StateConsumeOutcome.Encoded} for the input alternatives including `Valid.Encoded` and `Missing.Encoded`
 * @category models
 */
export const StateConsumeOutcome = S.TaggedUnion({
  Valid: {
    record: OAuthStateRecord.pipe(S.annotateKey({ description: "Valid unconsumed state record" }))
  },
  Missing: {},
  AlreadyConsumed: {},
  Expired: {}
}).pipe(
  $I.annotate("StateConsumeOutcome", {
    description: "Outcome of consuming a one-use OAuth state record"
  })
)

export type StateConsumeOutcome = typeof StateConsumeOutcome.Type

export declare namespace StateConsumeOutcome {
  /**
   * Valid state consume outcome.
   *
   * @category models
   */
  export type Valid = Extract<StateConsumeOutcome, { readonly _tag: "Valid" }>
  /**
   * Encoded namespace for a valid state consume outcome.
   *
   * @category models
   */
  export namespace Valid {
    /**
     * Encoded valid state consume outcome.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Valid"
      readonly record: OAuthStateRecord.Encoded
    }
  }
  /**
   * Missing state consume outcome.
   *
   * @category models
   */
  export type Missing = Extract<StateConsumeOutcome, { readonly _tag: "Missing" }>
  /**
   * Encoded namespace for a missing state consume outcome.
   *
   * @category models
   */
  export namespace Missing {
    /**
     * Encoded missing state outcome.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Missing"
    }
  }
  /**
   * Replayed state consume outcome.
   *
   * @category models
   */
  export type AlreadyConsumed = Extract<StateConsumeOutcome, { readonly _tag: "AlreadyConsumed" }>
  /**
   * Encoded namespace for a replayed state consume outcome.
   *
   * @category models
   */
  export namespace AlreadyConsumed {
    /**
     * Encoded replayed state outcome.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AlreadyConsumed"
    }
  }
  /**
   * Expired state consume outcome.
   *
   * @category models
   */
  export type Expired = Extract<StateConsumeOutcome, { readonly _tag: "Expired" }>
  /**
   * Encoded namespace for an expired state consume outcome.
   *
   * @category models
   */
  export namespace Expired {
    /**
     * Encoded expired state outcome.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Expired"
    }
  }
  /**
   * Encoded state consume outcome union.
   *
   * @see {@link StateConsumeOutcome} for the schema that distinguishes the cases including `Valid.Encoded` and `Missing.Encoded`
   * @category models
   */
  export type Encoded = Valid.Encoded | Missing.Encoded | AlreadyConsumed.Encoded | Expired.Encoded
}

/**
 * One-use state storage contract preventing CSRF and callback replay.
 *
 * @category services
 */
export interface QuickBooksOAuthStateStoreShape {
  /** Saves a freshly minted state record before redirecting the user to Intuit. */
  readonly save: (record: OAuthStateRecord) => Effect.Effect<void>
  /** Atomically consumes a state token once, distinguishing missing, expired and replayed states. */
  readonly consume: (input: {
    readonly state: string
    readonly now: DateTime.Utc
  }) => Effect.Effect<StateConsumeOutcome>
}

/**
 * Service storing one-use OAuth authorization state bindings.
 *
 * @category services
 */
export class QuickBooksOAuthStateStore extends Context.Service<
  QuickBooksOAuthStateStore,
  QuickBooksOAuthStateStoreShape
>()($I.id("QuickBooksOAuthStateStore")) {}

/**
 * In-memory atomic one-use OAuth state store layer.
 *
 * @category layers
 */
export const QuickBooksOAuthStateStoreMemory: Layer.Layer<QuickBooksOAuthStateStore> = Layer.effect(
  QuickBooksOAuthStateStore,
  Effect.gen(function* () {
    const statesRef = yield* Ref.make<HashMap.HashMap<string, OAuthStateRecord>>(HashMap.empty())

    const save: QuickBooksOAuthStateStoreShape["save"] = Effect.fn("QuickBooksOAuthStateStore.save")(function* (
      record: OAuthStateRecord
    ): Effect.fn.Return<void> {
      yield* Ref.update(statesRef, HashMap.set(record.state, record))
    })

    const consume: QuickBooksOAuthStateStoreShape["consume"] = Effect.fn("QuickBooksOAuthStateStore.consume")(
      function* (input: { readonly state: string; readonly now: DateTime.Utc }): Effect.fn.Return<StateConsumeOutcome> {
        return yield* Ref.modify(
          statesRef,
          (map): readonly [StateConsumeOutcome, HashMap.HashMap<string, OAuthStateRecord>] => {
            const found = HashMap.get(map, input.state)
            if (O.isNone(found)) {
              return [StateConsumeOutcome.cases.Missing.make({}), map] as const
            }
            if (found.value.consumed) {
              return [StateConsumeOutcome.cases.AlreadyConsumed.make({}), map] as const
            }
            const consumedRecord = OAuthStateRecord.make({
              state: found.value.state,
              environment: found.value.environment,
              tenantId: found.value.tenantId,
              redirectUri: found.value.redirectUri,
              scopes: found.value.scopes,
              expiresAt: found.value.expiresAt,
              consumed: true
            })
            const nextMap = HashMap.set(map, input.state, consumedRecord)
            if (DateTime.isGreaterThanOrEqualTo(input.now, found.value.expiresAt)) {
              return [StateConsumeOutcome.cases.Expired.make({}), nextMap] as const
            }
            return [StateConsumeOutcome.cases.Valid.make({ record: found.value }), nextMap] as const
          }
        )
      }
    )

    return QuickBooksOAuthStateStore.of({ save, consume })
  })
)

class TokenWireResponse extends S.Opaque<TokenWireResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    token_type: S.String,
    access_token: S.RedactedFromValue(S.NonEmptyString),
    refresh_token: S.RedactedFromValue(S.NonEmptyString),
    expires_in: S.Int.check(S.isGreaterThan(0)),
    x_refresh_token_expires_in: S.Int.check(S.isGreaterThan(0))
  }).pipe($I.annotate("TokenWireResponse", { description: "Intuit OAuth token endpoint JSON response" }), withJsonText)
) {}

class OAuthErrorBody extends S.Opaque<OAuthErrorBody, { readonly brand: unique symbol }>()(
  S.Struct({
    error: S.String.pipe(S.OptionFromOptionalKey),
    error_description: S.String.pipe(S.OptionFromOptionalKey)
  }).pipe($I.annotate("OAuthErrorBody", { description: "Intuit OAuth error JSON response" }), withJsonText)
) {}

class RevokeBody extends S.Opaque<RevokeBody, { readonly brand: unique symbol }>()(
  S.Struct({
    token: S.RedactedFromValue(S.NonEmptyString)
  }).pipe($I.annotate("RevokeBody", { description: "Intuit OAuth token revocation request body" }), withJsonText)
) {}

/**
 * Intuit OAuth 2.0 lifecycle service managing consent URLs, callback validation, code exchange, coordinated refresh and revocation.
 *
 * @category services
 */
export interface QuickBooksOAuthShape {
  /** Starts an OAuth authorization flow with a one-use state bound to tenant and redirect URI. */
  readonly startAuthorization: (input: {
    readonly tenantId: TenantId
    readonly ttlSeconds?: number
  }) => Effect.Effect<AuthorizationStart>
  /** Validates callback parameters including denial, one-use state binding, replay protection and realmId format. */
  readonly handleCallback: (input: {
    readonly tenantId: TenantId
    readonly redirectUri: string
    readonly params: OAuthCallbackParams
  }) => Effect.Effect<VerifiedCallback, QuickBooksOAuthError>
  /** Exchanges a verified authorization code for an initial token pair and stores the isolated connection atomically. */
  readonly exchangeCode: (callback: VerifiedCallback) => Effect.Effect<QuickBooksConnection, QuickBooksOAuthError>
  /** Refreshes a connection with singleflight concurrency coordination and atomic token rotation. */
  readonly refreshConnection: (input: {
    readonly key: ConnectionKey
    readonly force?: boolean
  }) => Effect.Effect<QuickBooksConnection, QuickBooksOAuthError | QuickBooksReconnectRequired>
  /** Revokes a connection's token at Intuit and removes the connection from storage. */
  readonly revokeConnection: (key: ConnectionKey) => Effect.Effect<void, QuickBooksOAuthError>
  /** Resolves valid credentials for a connection key, refreshing proactively when near or past expiry. */
  readonly resolveValidCredentials: (
    key: ConnectionKey
  ) => Effect.Effect<ResolvedCredentials, QuickBooksOAuthError | QuickBooksReconnectRequired>
}

/**
 * Service implementing the full QuickBooks Online OAuth 2.0 lifecycle.
 *
 * @category services
 */
export class QuickBooksOAuth extends Context.Service<QuickBooksOAuth, QuickBooksOAuthShape>()(
  $I.id("QuickBooksOAuth")
) {}

const readIntuitTid = (headers: Headers.Headers): O.Option<string> => Headers.get(headers, "intuit_tid")

const parseOAuthErrorBody = Effect.fnUntraced(function* (
  text: string
): Effect.fn.Return<{ readonly error: O.Option<string>; readonly description: O.Option<string> }> {
  const parsed = yield* OAuthErrorBody.FromJson.decodeEffect(text).pipe(Effect.option)
  return O.match(parsed, {
    onNone: () => ({ error: O.none(), description: O.none() }),
    onSome: (body) => ({ error: body.error, description: body.error_description })
  })
})

const isRevokedGrant = (input: { readonly status: number; readonly providerError: O.Option<string> }): boolean =>
  O.exists(input.providerError, (code) => code === "invalid_grant") ||
  (input.status === 400 && O.exists(input.providerError, (code) => code === "invalid_token"))

const requestTokenEndpoint = Effect.fn("QuickBooksOAuth.requestTokenEndpoint")(function* (input: {
  readonly httpClient: HttpClient.HttpClient
  readonly config: QuickBooksOAuthConfig
  readonly form: R.ReadonlyRecord<string, string>
  readonly failureKind: OAuthFailureKind
}): Effect.fn.Return<
  {
    readonly accessToken: Redacted.Redacted<string>
    readonly refreshToken: Redacted.Redacted<string>
    readonly expiresIn: number
    readonly refreshExpiresIn: number
    readonly intuitTid: O.Option<string>
  },
  QuickBooksOAuthError
> {
  const body = HttpBody.urlParams(UrlParams.fromInput(input.form))
  const request = HttpClientRequest.post(input.config.tokenEndpoint).pipe(
    HttpClientRequest.setHeader("Accept", "application/json"),
    HttpClientRequest.basicAuth(input.config.clientId, input.config.clientSecret),
    HttpClientRequest.setBody(body)
  )

  const response = yield* input.httpClient.execute(request).pipe(
    Effect.mapError(() =>
      QuickBooksOAuthError.make({
        kind: input.failureKind,
        message: "Intuit OAuth token endpoint transport request failed"
      })
    )
  )

  const intuitTid = readIntuitTid(response.headers)
  const text = yield* response.text.pipe(
    Effect.mapError(() =>
      QuickBooksOAuthError.make({
        kind: input.failureKind,
        message: "Failed to read Intuit OAuth token response body",
        status: O.some(response.status),
        intuitTid
      })
    )
  )

  if (response.status < 200 || response.status >= 300) {
    const parsed = yield* parseOAuthErrorBody(text)
    const message = O.isSome(parsed.description)
      ? parsed.description.value
      : `Intuit OAuth token request failed with HTTP ${response.status}`
    return yield* QuickBooksOAuthError.make({
      kind: input.failureKind,
      message,
      providerError: parsed.error,
      status: O.some(response.status),
      intuitTid
    })
  }

  const decoded = yield* TokenWireResponse.FromJson.decodeEffect(text).pipe(
    Effect.mapError(() =>
      QuickBooksOAuthError.make({
        kind: input.failureKind,
        message: "Intuit OAuth token response failed schema validation",
        status: O.some(response.status),
        intuitTid
      })
    )
  )

  return {
    accessToken: decoded.access_token,
    refreshToken: decoded.refresh_token,
    expiresIn: decoded.expires_in,
    refreshExpiresIn: decoded.x_refresh_token_expires_in,
    intuitTid
  }
})

const nowUtc = Effect.fnUntraced(function* (): Effect.fn.Return<DateTime.Utc> {
  const millis = yield* Clock.currentTimeMillis
  return DateTime.makeUnsafe(millis)
})

const validateBoundState = Effect.fnUntraced(function* (input: {
  readonly stateStore: QuickBooksOAuthStateStoreShape
  readonly stateValue: string
  readonly tenantId: TenantId
  readonly redirectUri: string
  readonly environment: QuickBooksEnvironment
}): Effect.fn.Return<OAuthStateRecord, QuickBooksOAuthError> {
  const now = yield* nowUtc()
  const outcome = yield* input.stateStore.consume({ state: input.stateValue, now })
  const record = yield* StateConsumeOutcome.match(outcome, {
    Valid: ({ record }) => Effect.succeed(record),
    Missing: () =>
      Effect.fail(
        QuickBooksOAuthError.make({
          kind: OAuthFailureKind.Enum.StateMismatch,
          message: "OAuth callback state was not recognized"
        })
      ),
    AlreadyConsumed: () =>
      Effect.fail(
        QuickBooksOAuthError.make({
          kind: OAuthFailureKind.Enum.StateReplayed,
          message: "OAuth callback state was already consumed"
        })
      ),
    Expired: () =>
      Effect.fail(
        QuickBooksOAuthError.make({
          kind: OAuthFailureKind.Enum.StateExpired,
          message: "OAuth callback state has expired"
        })
      )
  })
  if (
    record.tenantId !== input.tenantId ||
    record.redirectUri !== input.redirectUri ||
    record.environment !== input.environment
  ) {
    return yield* QuickBooksOAuthError.make({
      kind: OAuthFailureKind.Enum.StateMismatch,
      message: "OAuth callback state does not match the initiating tenant, environment or redirect URI"
    })
  }
  return OAuthStateRecord.make(record)
})

const validateConsentAndRealm = Effect.fnUntraced(function* (input: {
  readonly params: OAuthCallbackParams
  readonly record: OAuthStateRecord
}): Effect.fn.Return<VerifiedCallback, QuickBooksOAuthError> {
  if (O.isSome(input.params.error)) {
    const message = O.isSome(input.params.errorDescription)
      ? input.params.errorDescription.value
      : "User denied QuickBooks Online authorization"
    return yield* QuickBooksOAuthError.make({
      kind: OAuthFailureKind.Enum.AccessDenied,
      message,
      providerError: input.params.error
    })
  }
  if (O.isNone(input.params.code)) {
    return yield* QuickBooksOAuthError.make({
      kind: OAuthFailureKind.Enum.InvalidCallback,
      message: "OAuth callback omitted the authorization code"
    })
  }
  if (O.isNone(input.params.realmId)) {
    return yield* QuickBooksOAuthError.make({
      kind: OAuthFailureKind.Enum.InvalidRealmId,
      message: "OAuth callback omitted realmId"
    })
  }
  const realmId = yield* RealmId.decodeUnknownEffect(input.params.realmId.value).pipe(
    Effect.mapError(() =>
      QuickBooksOAuthError.make({
        kind: OAuthFailureKind.Enum.InvalidRealmId,
        message: "OAuth callback supplied a malformed realmId"
      })
    )
  )
  return VerifiedCallback.make({
    environment: input.record.environment,
    tenantId: input.record.tenantId,
    realmId,
    redirectUri: input.record.redirectUri,
    scopes: input.record.scopes,
    code: input.params.code.value
  })
})

/**
 * Live QuickBooksOAuth layer coordinating token exchange, atomic rotation, concurrent singleflight refresh and revocation.
 *
 * @category layers
 */
export const QuickBooksOAuthLive = (
  config: QuickBooksOAuthConfig
): Layer.Layer<QuickBooksOAuth, never, HttpClient.HttpClient | QuickBooksConnectionStore | QuickBooksOAuthStateStore> =>
  Layer.effect(
    QuickBooksOAuth,
    Effect.gen(function* () {
      const httpClient = yield* HttpClient.HttpClient
      const connectionStore = yield* QuickBooksConnectionStore
      const stateStore = yield* QuickBooksOAuthStateStore
      const locksRef = yield* Ref.make<HashMap.HashMap<string, Semaphore.Semaphore>>(HashMap.empty())

      const lockFor = Effect.fnUntraced(function* (key: ConnectionKey): Effect.fn.Return<Semaphore.Semaphore> {
        const storageKey = ConnectionKey.storageKeyOf(key)
        const existing = yield* Ref.get(locksRef)
        const found = HashMap.get(existing, storageKey)
        if (O.isSome(found)) return found.value
        const fresh = Semaphore.makeUnsafe(1)
        return yield* Ref.modify(locksRef, (map) => {
          const current = HashMap.get(map, storageKey)
          if (O.isSome(current)) return [current.value, map] as const
          return [fresh, HashMap.set(map, storageKey, fresh)] as const
        })
      })

      const startAuthorization: QuickBooksOAuthShape["startAuthorization"] = Effect.fn(
        "QuickBooksOAuth.startAuthorization"
      )(function* (input: {
        readonly tenantId: TenantId
        readonly ttlSeconds?: number
      }): Effect.fn.Return<AuthorizationStart> {
        const bytes = yield* Effect.sync(() => SecureRandom.randomBytesUnsafe(24))
        const state = Base64Url.encode(bytes)
        const now = yield* nowUtc()
        const ttlOpt = O.fromUndefinedOr(input.ttlSeconds)
        const ttl = O.isSome(ttlOpt) ? ttlOpt.value : 600
        const expiresAt = DateTime.add(now, { seconds: ttl })
        const record = OAuthStateRecord.make({
          state,
          environment: config.environment,
          tenantId: input.tenantId,
          redirectUri: config.redirectUri,
          scopes: config.scopes,
          expiresAt
        })
        yield* stateStore.save(record)
        const query = UrlParams.toString(
          UrlParams.fromInput({
            client_id: Redacted.value(config.clientId),
            redirect_uri: config.redirectUri,
            response_type: "code",
            scope: A.join(config.scopes, " "),
            state
          })
        )
        return AuthorizationStart.make({
          authorizationUrl: `${config.authorizationEndpoint}?${query}`,
          state,
          expiresAt
        })
      })

      const handleCallback: QuickBooksOAuthShape["handleCallback"] = Effect.fn("QuickBooksOAuth.handleCallback")(
        function* (input: {
          readonly tenantId: TenantId
          readonly redirectUri: string
          readonly params: OAuthCallbackParams
        }): Effect.fn.Return<VerifiedCallback, QuickBooksOAuthError> {
          if (O.isNone(input.params.state)) {
            return yield* QuickBooksOAuthError.make({
              kind: OAuthFailureKind.Enum.StateMismatch,
              message: "OAuth callback omitted the required state parameter"
            })
          }
          const record = yield* validateBoundState({
            stateStore,
            stateValue: input.params.state.value,
            tenantId: input.tenantId,
            redirectUri: input.redirectUri,
            environment: config.environment
          })
          return yield* validateConsentAndRealm({ params: input.params, record })
        }
      )

      const exchangeCode: QuickBooksOAuthShape["exchangeCode"] = Effect.fn("QuickBooksOAuth.exchangeCode")(function* (
        callback: VerifiedCallback
      ): Effect.fn.Return<QuickBooksConnection, QuickBooksOAuthError> {
        const token = yield* requestTokenEndpoint({
          httpClient,
          config,
          form: {
            grant_type: "authorization_code",
            code: Redacted.value(callback.code),
            redirect_uri: callback.redirectUri
          },
          failureKind: OAuthFailureKind.Enum.TokenExchangeFailed
        })
        const now = yield* nowUtc()
        const connection = QuickBooksConnection.make({
          key: ConnectionKey.make({
            environment: callback.environment,
            tenantId: callback.tenantId,
            realmId: callback.realmId
          }),
          accessToken: token.accessToken,
          refreshToken: token.refreshToken,
          accessTokenExpiresAt: DateTime.add(now, { seconds: token.expiresIn }),
          refreshTokenExpiresAt: DateTime.add(now, { seconds: token.refreshExpiresIn }),
          scopes: callback.scopes,
          status: ConnectionStatus.Enum.Active
        })
        return yield* connectionStore.put(connection)
      })

      const loadActiveConnection = Effect.fnUntraced(function* (
        key: ConnectionKey
      ): Effect.fn.Return<QuickBooksConnection, QuickBooksReconnectRequired> {
        const stored = yield* connectionStore.get(key)
        if (O.isNone(stored)) {
          return yield* QuickBooksReconnectRequired.make({
            reason: ReconnectReason.Enum.ConnectionMissing,
            tenantId: key.tenantId,
            realmId: key.realmId,
            message: "No authorized QuickBooks Online connection exists for this tenant, environment and realm"
          })
        }
        const current = stored.value
        if (ConnectionStatus.is.ReconnectRequired(current.status) || ConnectionStatus.is.Revoked(current.status)) {
          return yield* QuickBooksReconnectRequired.make({
            reason: ReconnectReason.Enum.ConnectionRevoked,
            tenantId: key.tenantId,
            realmId: key.realmId,
            message: "QuickBooks Online connection requires re-authorization"
          })
        }
        return current
      })

      const performLockedRefresh = Effect.fnUntraced(function* (input: {
        readonly key: ConnectionKey
        readonly force: boolean
      }): Effect.fn.Return<QuickBooksConnection, QuickBooksOAuthError | QuickBooksReconnectRequired> {
        const { key } = input
        const current = yield* loadActiveConnection(key)
        const now = yield* nowUtc()
        if (QuickBooksConnection.isRefreshTokenExpiredAt({ connection: current, now })) {
          yield* connectionStore.markReconnectRequired(key)
          return yield* QuickBooksReconnectRequired.make({
            reason: ReconnectReason.Enum.RefreshTokenExpired,
            tenantId: key.tenantId,
            realmId: key.realmId,
            message: "QuickBooks Online refresh token has expired; user must reconnect"
          })
        }
        if (
          !input.force &&
          !QuickBooksConnection.isAccessTokenExpiredAt({
            connection: current,
            now,
            marginSeconds: config.refreshMarginSeconds
          })
        ) {
          return current
        }
        const token = yield* requestTokenEndpoint({
          httpClient,
          config,
          form: {
            grant_type: "refresh_token",
            refresh_token: Redacted.value(current.refreshToken)
          },
          failureKind: OAuthFailureKind.Enum.TokenRefreshFailed
        }).pipe(
          Effect.catch((error): Effect.Effect<never, QuickBooksOAuthError | QuickBooksReconnectRequired> => {
            const status = O.isSome(error.status) ? error.status.value : 0
            if (isRevokedGrant({ status, providerError: error.providerError })) {
              return connectionStore.markReconnectRequired(key).pipe(
                Effect.flatMap(() =>
                  Effect.fail(
                    QuickBooksReconnectRequired.make({
                      reason: ReconnectReason.Enum.RefreshTokenRevoked,
                      tenantId: key.tenantId,
                      realmId: key.realmId,
                      message: "QuickBooks Online grant was revoked; user must reconnect",
                      intuitTid: error.intuitTid
                    })
                  )
                )
              )
            }
            return Effect.fail(error)
          })
        )
        const refreshedAt = yield* nowUtc()
        const candidate = QuickBooksConnection.make({
          key: current.key,
          accessToken: token.accessToken,
          refreshToken: token.refreshToken,
          accessTokenExpiresAt: DateTime.add(refreshedAt, { seconds: token.expiresIn }),
          refreshTokenExpiresAt: DateTime.add(refreshedAt, { seconds: token.refreshExpiresIn }),
          scopes: current.scopes,
          status: ConnectionStatus.Enum.Active,
          version: current.version,
          apiBaseUrl: current.apiBaseUrl,
          minorVersion: current.minorVersion
        })
        const swapped = yield* connectionStore.compareAndSwap({
          expectedVersion: current.version,
          next: candidate
        })
        return yield* CompareAndSwapResult.match(swapped, {
          Updated: ({ connection }) => Effect.succeed(QuickBooksConnection.make(connection)),
          Conflict: ({ current: latest }) =>
            Effect.fromOption(latest).pipe(
              Effect.mapBoth({
                onSuccess: (fresh) => QuickBooksConnection.make(fresh),
                onFailure: () =>
                  QuickBooksReconnectRequired.make({
                    reason: ReconnectReason.Enum.ConnectionMissing,
                    tenantId: key.tenantId,
                    realmId: key.realmId,
                    message: "Connection disappeared during concurrent refresh"
                  })
              })
            )
        })
      })

      const refreshConnection: QuickBooksOAuthShape["refreshConnection"] = Effect.fn(
        "QuickBooksOAuth.refreshConnection"
      )(function* (input: {
        readonly key: ConnectionKey
        readonly force?: boolean
      }): Effect.fn.Return<QuickBooksConnection, QuickBooksOAuthError | QuickBooksReconnectRequired> {
        const semaphore = yield* lockFor(input.key)
        const forceOpt = O.fromUndefinedOr(input.force)
        const force = O.isSome(forceOpt) ? forceOpt.value : false
        return yield* semaphore.withPermits(1)(performLockedRefresh({ key: input.key, force }))
      })

      const revokeConnection: QuickBooksOAuthShape["revokeConnection"] = Effect.fn("QuickBooksOAuth.revokeConnection")(
        function* (key: ConnectionKey): Effect.fn.Return<void, QuickBooksOAuthError> {
          const stored = yield* connectionStore.get(key)
          if (O.isNone(stored)) return
          const payload = yield* RevokeBody.FromJson.encodeEffect(
            RevokeBody.make({ token: stored.value.refreshToken })
          ).pipe(
            Effect.mapError(() =>
              QuickBooksOAuthError.make({
                kind: OAuthFailureKind.Enum.TokenRevokeFailed,
                message: "Failed to encode Intuit OAuth revocation request body"
              })
            )
          )
          const request = HttpClientRequest.post(config.revocationEndpoint).pipe(
            HttpClientRequest.setHeader("Accept", "application/json"),
            HttpClientRequest.basicAuth(config.clientId, config.clientSecret),
            HttpClientRequest.setBody(HttpBody.text(payload, "application/json"))
          )
          const response = yield* httpClient.execute(request).pipe(
            Effect.mapError(() =>
              QuickBooksOAuthError.make({
                kind: OAuthFailureKind.Enum.TokenRevokeFailed,
                message: "Intuit OAuth revocation request failed"
              })
            )
          )
          const intuitTid = readIntuitTid(response.headers)
          if (response.status < 200 || response.status >= 300) {
            return yield* QuickBooksOAuthError.make({
              kind: OAuthFailureKind.Enum.TokenRevokeFailed,
              message: `Intuit OAuth revocation failed with HTTP ${response.status}`,
              status: O.some(response.status),
              intuitTid
            })
          }
          yield* connectionStore.remove(key)
        }
      )

      const resolveValidCredentials: QuickBooksOAuthShape["resolveValidCredentials"] = Effect.fn(
        "QuickBooksOAuth.resolveValidCredentials"
      )(function* (
        key: ConnectionKey
      ): Effect.fn.Return<ResolvedCredentials, QuickBooksOAuthError | QuickBooksReconnectRequired> {
        const current = yield* loadActiveConnection(key)
        const now = yield* nowUtc()
        if (
          QuickBooksConnection.isAccessTokenExpiredAt({
            connection: current,
            now,
            marginSeconds: config.refreshMarginSeconds
          })
        ) {
          const refreshed = yield* refreshConnection({ key, force: false })
          return ResolvedCredentials.fromConnection(refreshed)
        }
        return ResolvedCredentials.fromConnection(current)
      })

      return QuickBooksOAuth.of({
        startAuthorization,
        handleCallback,
        exchangeCode,
        refreshConnection,
        revokeConnection,
        resolveValidCredentials
      })
    })
  )

/**
 * Builds a QuickBooksCredentials layer backed by QuickBooksOAuth for a specific environment, tenant and realm connection key.
 *
 * @category layers
 */
export const QuickBooksCredentialsFromOAuth = (
  key: ConnectionKey
): Layer.Layer<QuickBooksCredentials, never, QuickBooksOAuth> =>
  Layer.effect(
    QuickBooksCredentials,
    Effect.gen(function* () {
      const oauth = yield* QuickBooksOAuth
      const resolve: QuickBooksCredentialsShape["resolve"] = oauth.resolveValidCredentials(key)
      return QuickBooksCredentials.of({ resolve })
    })
  )

/**
 * Extracts OAuthCallbackParams from a full callback URL string with redacted authorization code.
 *
 * @category converting
 */
export const parseCallbackUrl = (callbackUrl: string): O.Option<OAuthCallbackParams> =>
  O.map(S.decodeOption(S.URLFromString)(callbackUrl), (url) => {
    const state = O.fromNullishOr(url.searchParams.get("state"))
    const code = O.fromNullishOr(url.searchParams.get("code")).pipe(
      O.filter((value) => Str.isNonEmpty(value)),
      O.map(Redacted.make)
    )
    const realmId = O.fromNullishOr(url.searchParams.get("realmId"))
    const error = O.fromNullishOr(url.searchParams.get("error"))
    const errorDescription = O.fromNullishOr(url.searchParams.get("error_description"))
    return OAuthCallbackParams.make({
      state,
      code,
      realmId,
      error,
      errorDescription
    })
  })

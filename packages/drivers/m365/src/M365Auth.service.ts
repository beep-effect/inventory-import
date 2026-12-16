/**
 * Microsoft Graph token acquisition for the Microsoft 365 driver: the
 * delegated lane below, and the app-only lane (`M365Auth.makeAppOnlyLayer`,
 * client-credentials against Graph `/.default`, certificate-first).
 *
 * **Details**
 *
 * The delegated lane implements OAuth2 authorization-code + PKCE as a public client via
 * `@azure/msal-node` with silent refresh, optionally persisting the MSAL token
 * cache encrypted via `@azure/msal-node-extensions` when `tokenCachePath` is
 * configured (DPAPI / Keychain / libsecret). That extension is an optional peer
 * dependency the host installs, loaded only when a cache path is set.
 * Interactive redirect capture is injected by the host; the driver never owns a
 * loopback HTTP server.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import type {
  AccountInfo,
  AuthenticationResult,
  ConfidentialClientApplication,
  Configuration,
  CryptoProvider,
  PublicClientApplication
} from "@azure/msal-node"

import { getSomesStruct } from "@beep/utils/Option"

import type { M365AppOnlyConfigInput } from "./M365.config.ts"
import {
  M365AppOnlyCredential,
  ResolvedM365Config,
  m365AppOnlyScope,
  resolveM365AppOnlyAuthority,
  resolveM365Config
} from "./M365.config.ts"
import { M365ConfigInput } from "./M365.config.ts"
import { M365Error } from "./M365.errors.ts"
import { $I } from "./internal/identity.ts"
import type { ICachePlugin } from "./internal/msalCachePlugin.ts"
import { encryptedFilePlugin, storePlugin } from "./internal/msalCachePlugin.ts"

const CryptoProviderFromSelf = S.declare((u: unknown): u is CryptoProvider => P.isObject(u)).pipe(
  $I.annotate("CryptoProviderFromSelf", {
    description:
      "In-process MSAL CryptoProvider handle carried through the auth runtime. MSAL is imported dynamically, so no static constructor exists for S.instanceOf; the handle is never decoded from external input."
  })
)

const PublicClientApplicationFromSelf = S.declare((u: unknown): u is PublicClientApplication => P.isObject(u)).pipe(
  $I.annotate("PublicClientApplicationFromSelf", {
    description:
      "In-process MSAL PublicClientApplication handle carried through the auth runtime. MSAL is imported dynamically, so no static constructor exists for S.instanceOf; the handle is never decoded from external input."
  })
)

const InteractiveAuthorizerFromSelf = S.declare((u: unknown): u is M365InteractiveAuthorizer => P.isFunction(u)).pipe(
  $I.annotate("InteractiveAuthorizerFromSelf", {
    description: "Host-supplied interactive authorizer function carried through the auth runtime."
  })
)

class M365AuthRuntime extends S.Opaque<M365AuthRuntime, { readonly brand: unique symbol }>()(
  S.Struct({
    crypto: CryptoProviderFromSelf,
    interactiveAuthorizer: S.Option(InteractiveAuthorizerFromSelf),
    pca: PublicClientApplicationFromSelf,
    resolved: ResolvedM365Config
  }).pipe(
    $I.annotate("M365AuthRuntime", {
      description:
        "In-process MSAL auth runtime: crypto provider, public client, resolved config, and optional host authorizer."
    })
  )
) {}

/**
 * Interactive authorization request handed to the host-owned redirect-capture flow.
 *
 * **Details**
 *
 * Authorization request passed from the MSAL token provider to the host-owned redirect-capture flow.
 *
 * @see {@link M365AuthorizationRequest.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class M365AuthorizationRequest extends S.Opaque<M365AuthorizationRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    authUrl: S.String.annotateKey({
      description: "MSAL authorization URL the host should open for the user."
    }),
    redirectUri: S.String.annotateKey({
      description: "Redirect URI registered with Entra and captured by the host-owned authorizer."
    })
  }).pipe(
    $I.annotate("M365AuthorizationRequest", {
      description: "Interactive authorization request handed to the host-owned redirect-capture flow."
    })
  )
) {}

export declare namespace M365AuthorizationRequest {
  /**
   * {@link M365AuthorizationRequest} as it is encoded.
   *
   * @see {@link M365AuthorizationRequest} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly authUrl: string
    readonly redirectUri: string
  }
}

/**
 * Host-supplied interactive authorizer.
 *
 * **Details**
 *
 * The host owns browser opening and loopback/sidecar redirect capture, then
 * returns only the authorization code to the driver.
 *
 * The host opens the browser (or an equivalent user navigation), captures the authorization redirect at its own
 * redirect URI and returns only the code; token exchange and token persistence stay inside {@link M365Auth}.
 *
 * @category services
 */
export type M365InteractiveAuthorizer = (req: M365AuthorizationRequest) => Effect.Effect<string, M365Error>

/**
 * Host-supplied storage for the serialized MSAL token cache.
 *
 * **Details**
 *
 * An alternative to `tokenCachePath` (which needs the optional
 * `@azure/msal-node-extensions` peer): the host decides where the cache lives
 * and how it is protected, for example a DPAPI-protected file. `load` answers
 * `None` before the first sign-in. The driver deserializes the loaded cache
 * before every MSAL cache access and calls `save` only when MSAL changed the
 * cache. The contents are the serialized MSAL cache, refresh tokens included:
 * never store them in clear.
 *
 * @category services
 */
export type M365TokenCachePersistence = {
  readonly load: Effect.Effect<O.Option<string>, M365Error>
  readonly save: (contents: string) => Effect.Effect<void, M365Error>
}

/**
 * Options of the delegated token provider beyond its configuration.
 *
 * @category models
 */
export type M365DelegatedAuthOptions = {
  /**
   * Captures the authorization redirect for the interactive flow.
   */
  readonly interactiveAuthorizer?: M365InteractiveAuthorizer
  /**
   * Host-owned token cache storage; takes precedence over `tokenCachePath`.
   */
  readonly tokenCache?: M365TokenCachePersistence
}

const importMsalNode = Effect.tryPromise({
  try: () => import("@azure/msal-node"),
  catch: (cause) => M365Error.fromReason("Config", { cause })
})

/** A cause the error reduces to its label, `NullAuthenticationResult`. */
const nullAuthenticationResultCause = { name: "NullAuthenticationResult" }
/** A cause the error reduces to its label, `AmbiguousCachedAccounts`. */
const ambiguousCachedAccountsCause = { name: "AmbiguousCachedAccounts" }

const requireAuthenticationResult = (
  result: AuthenticationResult | null
): Effect.Effect<AuthenticationResult, M365Error> =>
  pipe(
    O.fromNullishOr(result),
    O.match({
      onNone: () => M365Error.failEffectFromReason("Auth", { cause: nullAuthenticationResultCause }),
      onSome: Effect.succeed
    })
  )

const cachedAccount = (accounts: ReadonlyArray<AccountInfo>): Effect.Effect<O.Option<AccountInfo>, M365Error> =>
  A.length(accounts) > 1
    ? M365Error.failEffectFromReason("Auth", { cause: ambiguousCachedAccountsCause })
    : Effect.succeed(A.head(accounts))

const buildCachePlugin = ({
  resolved,
  tokenCache
}: {
  readonly resolved: ResolvedM365Config
  readonly tokenCache: O.Option<M365TokenCachePersistence>
}): Effect.Effect<O.Option<ICachePlugin>, M365Error> =>
  O.match(tokenCache, {
    onNone: () =>
      O.match(resolved.tokenCachePath, {
        onNone: () => Effect.succeedNone,
        onSome: (cachePath) => Effect.asSome(encryptedFilePlugin(cachePath))
      }),
    onSome: (persistence) => Effect.succeedSome(storePlugin(persistence))
  })

const interactiveAcquire = Effect.fnUntraced(function* (
  runtime: M365AuthRuntime
): Effect.fn.Return<AuthenticationResult, M365Error> {
  const authorizer = yield* pipe(
    runtime.interactiveAuthorizer,
    O.match({
      onNone: () => M365Error.failEffectFromReason("Auth"),
      onSome: Effect.succeed
    })
  )
  const pkce = yield* Effect.tryPromise({
    try: () => runtime.crypto.generatePkceCodes(),
    catch: (cause) => M365Error.fromReason("Auth", { cause })
  })
  const authUrl = yield* Effect.tryPromise({
    try: () =>
      runtime.pca.getAuthCodeUrl({
        codeChallenge: pkce.challenge,
        codeChallengeMethod: "S256",
        redirectUri: runtime.resolved.redirectUri,
        scopes: [...runtime.resolved.scopes]
      }),
    catch: (cause) => M365Error.fromReason("Auth", { cause })
  })
  const code = yield* authorizer(
    M365AuthorizationRequest.make({
      authUrl,
      redirectUri: runtime.resolved.redirectUri
    })
  )
  return yield* Effect.tryPromise({
    try: () =>
      runtime.pca.acquireTokenByCode({
        code,
        codeVerifier: pkce.verifier,
        redirectUri: runtime.resolved.redirectUri,
        scopes: [...runtime.resolved.scopes]
      }),
    catch: (cause) => M365Error.fromReason("Auth", { cause })
  }).pipe(Effect.flatMap(requireAuthenticationResult))
})

const acquireDelegatedToken = Effect.fn("M365Auth.acquireToken")(function* (
  runtime: M365AuthRuntime
): Effect.fn.Return<Redacted.Redacted<string>, M365Error> {
  const accounts = yield* Effect.tryPromise({
    try: () => runtime.pca.getTokenCache().getAllAccounts(),
    catch: (cause) => M365Error.fromReason("Auth", { cause })
  })
  const account = yield* cachedAccount(accounts)
  const result = yield* pipe(
    account,
    O.match({
      onNone: () => interactiveAcquire(runtime),
      onSome: (account) =>
        Effect.tryPromise({
          try: () => runtime.pca.acquireTokenSilent({ account, scopes: [...runtime.resolved.scopes] }),
          catch: (cause) => M365Error.fromReason("Auth", { cause })
        }).pipe(
          Effect.flatMap(requireAuthenticationResult),
          Effect.catch(() => interactiveAcquire(runtime))
        )
    })
  )
  return Redacted.make(result.accessToken)
})

type ConfidentialClientAuth = Pick<NonNullable<Configuration["auth"]>, "clientCertificate" | "clientSecret">

const confidentialClientAuth: (credential: M365AppOnlyCredential) => ConfidentialClientAuth =
  M365AppOnlyCredential.match({
    M365CertificateCredential: (credential) => ({
      clientCertificate: {
        privateKey: Redacted.value(credential.privateKey),
        thumbprintSha256: credential.thumbprintSha256
      }
    }),
    M365ClientSecretCredential: (credential) => ({ clientSecret: Redacted.value(credential.clientSecret) })
  })

const acquireAppOnlyToken = Effect.fn("M365Auth.acquireAppOnlyToken")(function* ({
  cca,
  scope
}: {
  readonly cca: ConfidentialClientApplication
  readonly scope: string
}): Effect.fn.Return<Redacted.Redacted<string>, M365Error> {
  const result = yield* Effect.tryPromise({
    try: () => cca.acquireTokenByClientCredential({ scopes: [scope] }),
    catch: (cause) => M365Error.fromReason("Auth", { cause })
  }).pipe(Effect.flatMap(requireAuthenticationResult))
  return Redacted.make(result.accessToken)
})

const makeDelegatedAuth = Effect.fnUntraced(function* ({
  config,
  options
}: {
  readonly config: M365ConfigInput
  readonly options: O.Option<M365DelegatedAuthOptions>
}): Effect.fn.Return<M365AuthShape, M365Error> {
  const resolved = resolveM365Config(config)
  const Msal = yield* importMsalNode
  const cachePlugin = yield* buildCachePlugin({
    resolved,
    tokenCache: O.flatMap(options, (given) => O.fromUndefinedOr(given.tokenCache))
  })
  const pca = new Msal.PublicClientApplication({
    auth: { authority: resolved.authority, clientId: resolved.clientId },
    cache: getSomesStruct({ cachePlugin }),
    system: {
      loggerOptions: {
        logLevel: Msal.LogLevel.Error,
        loggerCallback: () => {},
        piiLoggingEnabled: false
      }
    }
  })
  const crypto = new Msal.CryptoProvider()
  const runtime = M365AuthRuntime.make({
    crypto,
    interactiveAuthorizer: O.flatMap(options, (given) => O.fromUndefinedOr(given.interactiveAuthorizer)),
    pca,
    resolved
  })
  const acquireToken: M365AuthShape["acquireToken"] = acquireDelegatedToken(runtime)
  return M365Auth.of({ acquireToken })
})

/**
 * The token-provider contract consumed by the `M365` service: a
 * re-runnable Effect yielding a redacted Graph access token (silent when a
 * cached account exists, interactive otherwise).
 *
 * @category services
 */
export interface M365AuthShape {
  readonly acquireToken: Effect.Effect<Redacted.Redacted<string>, M365Error>
}

/**
 * Delegated Microsoft Graph token provider service.
 *
 * @category services
 */
export class M365Auth extends Context.Service<M365Auth, M365AuthShape>()($I.id("M365Auth")) {
  /**
   * Build a token provider that returns a fixed token. Use for tests or when an
   * external component already minted a delegated Graph token.
   *
   * @category layers
   */
  static readonly layerStatic = (token: Redacted.Redacted<string>): Layer.Layer<M365Auth> =>
    Layer.sync(M365Auth, () => {
      const acquireToken: M365AuthShape["acquireToken"] = Effect.succeed(token)
      return M365Auth.of({ acquireToken })
    })

  /**
   * Build the live MSAL-backed token provider (auth-code + PKCE, silent refresh,
   * a host-owned cache when `options.tokenCache` is given, otherwise an
   * encrypted cache when `tokenCachePath` is configured).
   *
   * @category layers
   */
  static readonly makeLayer: {
    /**
     * Data-last: the auth options first, for a pipe over the configuration.
     *
     * **Example** (A token provider in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import * as Layer from "effect/Layer"
     *
     * import { M365Auth } from "@beep/m365/M365Auth"
     * import { M365ConfigInput } from "@beep/m365/M365Config"
     *
     * const auth = pipe(M365ConfigInput.make({ tenantId: "common", clientId: "client-id" }), M365Auth.makeLayer({}))
     * Layer.isLayer(auth) // => true
     * ```
     */
    (options: M365DelegatedAuthOptions): (self: M365ConfigInput) => Layer.Layer<M365Auth, M365Error>
    /**
     * Data-first: the configuration and, when needed, the auth options.
     *
     * **Example** (A token provider)
     *
     * ```ts
     * import * as Layer from "effect/Layer"
     *
     * import { M365Auth } from "@beep/m365/M365Auth"
     * import { M365ConfigInput } from "@beep/m365/M365Config"
     *
     * const auth = M365Auth.makeLayer(M365ConfigInput.make({ tenantId: "common", clientId: "client-id" }), {})
     * Layer.isLayer(auth) // => true
     * ```
     */
    (self: M365ConfigInput, options?: M365DelegatedAuthOptions): Layer.Layer<M365Auth, M365Error>
  } = dual(
    (args) => M365ConfigInput.is(args[0]),
    (self: M365ConfigInput, options?: M365DelegatedAuthOptions): Layer.Layer<M365Auth, M365Error> =>
      Layer.effect(M365Auth, makeDelegatedAuth({ config: self, options: O.fromUndefinedOr(options) }))
  )

  /**
   * Build the live app-only token provider (client-credentials grant against
   * Graph `/.default`, certificate-first).
   *
   * **Details**
   *
   * There is no user, redirect or persisted cache on this lane; MSAL serves
   * `acquireToken` from its in-memory cache until the token nears expiry. The token's
   * reach is whatever the service principal has been assigned; for mailbox
   * access that should be an Exchange RBAC-for-Applications assignment scoped
   * to specific mailboxes, never a tenant-wide application permission.
   *
   * @category layers
   */
  static readonly makeAppOnlyLayer = (config: M365AppOnlyConfigInput): Layer.Layer<M365Auth, M365Error> =>
    Layer.effect(M365Auth, makeAppOnlyAuth(config))
}

const makeAppOnlyAuth = Effect.fnUntraced(function* (
  config: M365AppOnlyConfigInput
): Effect.fn.Return<M365AuthShape, M365Error> {
  const Msal = yield* importMsalNode
  const cca = yield* Effect.try({
    try: () =>
      new Msal.ConfidentialClientApplication({
        auth: {
          authority: resolveM365AppOnlyAuthority(config),
          clientId: config.clientId,
          ...confidentialClientAuth(config.credential)
        },
        system: {
          loggerOptions: {
            logLevel: Msal.LogLevel.Error,
            loggerCallback: () => {},
            piiLoggingEnabled: false
          }
        }
      }),
    catch: (cause) => M365Error.fromReason("Config", { cause })
  })
  const acquireToken: M365AuthShape["acquireToken"] = acquireAppOnlyToken({
    cca,
    scope: m365AppOnlyScope(config.graphBaseUrl)
  })
  return M365Auth.of({ acquireToken })
})

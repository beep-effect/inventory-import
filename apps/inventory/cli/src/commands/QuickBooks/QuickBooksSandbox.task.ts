/**
 * Opt-in QuickBooks sandbox acceptance scenario. Credentials and connection state live only for this invocation.
 *
 * @packageDocumentation
 */

import * as BunHttpServer from "@effect/platform-bun/BunHttpServer"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import * as HttpServer from "effect/http/HttpServer"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import {
  ConnectionKey,
  DEFAULT_MINOR_VERSION,
  QuickBooksEnvironment,
  QuickBooksOAuthConfig,
  TenantId
} from "@beep/quickbooks-online/Config"
import { QuickBooksConnectionStoreMemory } from "@beep/quickbooks-online/Credentials"
import type {
  QuickBooksApiError,
  QuickBooksOAuthError,
  QuickBooksReconnectRequired
} from "@beep/quickbooks-online/Errors"
import {
  QuickBooksCredentialsFromOAuth,
  QuickBooksOAuth,
  QuickBooksOAuthLive,
  QuickBooksOAuthStateStoreMemory,
  parseCallbackUrl
} from "@beep/quickbooks-online/OAuth"
import { createCustomer, queryCustomer, readCompanyInfo, readCustomer } from "@beep/quickbooks-online/Operations"
import { QuickBooksProtocolLive } from "@beep/quickbooks-online/Protocol"
import { QuickBooksRetryNone } from "@beep/quickbooks-online/Retry"

import { CommandFailed } from "../../Cli.errors.ts"

const failure = (message: string): CommandFailed => CommandFailed.make({ message })

/**
 * Accept only an explicitly registered loopback HTTP callback with a fixed port and path.
 *
 * @category converting
 */
export const sandboxRedirect = (value: string): O.Option<URL> =>
  S.decodeOption(S.URLFromString)(value).pipe(
    O.filter(
      (url) =>
        url.protocol === "http:" &&
        (url.hostname === "localhost" || url.hostname === "127.0.0.1") &&
        Str.isNonEmpty(url.port) &&
        url.pathname !== "/" &&
        A.every([url.username, url.password, url.search, url.hash], Str.isEmpty)
    )
  )

const readSecret = Effect.fnUntraced(
  function* (
    reference: string
  ): Effect.fn.Return<
    Redacted.Redacted<string>,
    CommandFailed | PlatformError.PlatformError,
    Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
  > {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
    const child = yield* spawner.spawn(
      ChildProcess.make("op", ["read", reference, "--no-newline"], {
        stdin: "ignore",
        stdout: "pipe",
        stderr: "ignore"
      })
    )
    const [value, code] = yield* Effect.all([child.stdout.pipe(Stream.decodeText(), Stream.mkString), child.exitCode], {
      concurrency: "unbounded"
    })
    if (code !== 0 || Str.isEmpty(value)) return yield* failure("1Password credential read failed; run op-doctor.")
    return Redacted.make(value)
  },
  Effect.scoped,
  Effect.timeout("30 seconds"),
  Effect.mapError(() => failure("1Password credential read failed; run op-doctor."))
)

/**
 * Exercise the accounting surface with a uniquely named, non-posting synthetic customer and verify its identity.
 *
 * @category programs
 */
export const sandboxScenario = Effect.fnUntraced(
  function* <R>(input: {
    readonly config: QuickBooksOAuthConfig
    readonly consent: (url: string) => Effect.Effect<Redacted.Redacted<string>, CommandFailed, R>
    readonly report: (message: string) => Effect.Effect<void>
  }): Effect.fn.Return<
    void,
    CommandFailed | QuickBooksApiError | QuickBooksOAuthError | QuickBooksReconnectRequired | S.SchemaError,
    Scope.Scope | HttpClient.HttpClient | R
  > {
    if (input.config.environment !== QuickBooksEnvironment.Enum.Sandbox) return yield* failure("Sandbox only.")
    const oauthLayer = QuickBooksOAuthLive(input.config).pipe(
      Layer.provide(Layer.mergeAll(QuickBooksConnectionStoreMemory, QuickBooksOAuthStateStoreMemory))
    )
    const context = yield* Layer.build(oauthLayer)
    const oauth = Context.get(context, QuickBooksOAuth)
    const tenantId = TenantId.make("sandbox-acceptance")
    const start = yield* oauth.startAuthorization({ tenantId })
    const callback = yield* input.consent(start.authorizationUrl)
    const callbackUrl = Redacted.value(callback)
    const params = yield* parseCallbackUrl(callbackUrl).pipe(
      Effect.fromOption,
      Effect.mapError(() => failure("Invalid authorization callback."))
    )
    const verified = yield* oauth.handleCallback({ tenantId, redirectUri: input.config.redirectUri, params })
    const key = ConnectionKey.make({
      environment: verified.environment,
      tenantId: verified.tenantId,
      realmId: verified.realmId
    })
    const scenario = Effect.gen(function* () {
      const credentials = QuickBooksCredentialsFromOAuth(key).pipe(Layer.provide(Layer.succeedContext(context)))
      const protocol = QuickBooksProtocolLive.pipe(Layer.provide(Layer.mergeAll(credentials, QuickBooksRetryNone)))
      const protocolContext = yield* Layer.build(protocol)
      yield* Effect.gen(function* () {
        yield* input.report("Authorization: succeeded")
        yield* readCompanyInfo()
        yield* input.report("CompanyInfo read: succeeded")
        const name = `Beep Sandbox ${SecureRandom.uuidV4Unsafe()}`
        const created = yield* createCustomer({ body: { DisplayName: name } })
        const entityId = yield* S.decodeUnknownEffect(S.NonEmptyString)(created.entity.Id)
        yield* input.report("Synthetic Customer created: succeeded")
        const read = yield* readCustomer({ entityId })
        if (read.entity.Id !== entityId || read.entity.DisplayName !== name) {
          return yield* failure("Customer read-back did not match the synthetic record.")
        }
        yield* input.report("Customer read-back: succeeded")
        const query = yield* queryCustomer({ query: `SELECT * FROM Customer WHERE DisplayName = '${name}'` })
        if (!A.some(query.items, (item) => item.Id === entityId && item.DisplayName === name)) {
          return yield* failure("Customer query did not return the synthetic record.")
        }
        yield* input.report("Customer query: succeeded")
        yield* oauth.refreshConnection({ key, force: true })
        yield* input.report("Forced token refresh: succeeded")
        yield* readCompanyInfo()
        yield* input.report("CompanyInfo read after refresh: succeeded")
      }).pipe(Effect.provideContext(protocolContext))
    })
    yield* Effect.acquireUseRelease(
      oauth.exchangeCode(verified),
      () => scenario,
      () =>
        oauth.revokeConnection(key).pipe(
          Effect.andThen(input.report("Disconnect: succeeded")),
          Effect.tapError(() => input.report("Disconnect: failed; revoke the sandbox app grant in Intuit."))
        )
    )
  },
  Effect.scoped,
  Effect.withTracerEnabled(false),
  Effect.mapError(() =>
    failure("Sandbox scenario failed. See completed operation labels above; no response payload was recorded.")
  )
)

const loopbackConsent = (redirect: URL) =>
  Effect.fnUntraced(
    function* (
      authorizationUrl: string
    ): Effect.fn.Return<
      Redacted.Redacted<string>,
      CommandFailed | PlatformError.PlatformError | Cause.TimeoutError | HttpServerError.ServeError,
      Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const callback = yield* Deferred.make<Redacted.Redacted<string>>()
      const server = yield* BunHttpServer.make({ hostname: "127.0.0.1", port: Number(redirect.port) })
      yield* Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        const url = HttpServerRequest.toURL(request)
        const headers = { "cache-control": "no-store", "referrer-policy": "no-referrer" }
        if (
          request.method !== "GET" ||
          !O.isSome(url) ||
          url.value.origin !== redirect.origin ||
          url.value.pathname !== redirect.pathname
        ) {
          return HttpServerResponse.text("Not found.", { status: 404, headers })
        }
        yield* Deferred.succeed(callback, Redacted.make(url.value.href))
        return HttpServerResponse.text("Callback received. Return to the terminal.", { headers })
      }).pipe(HttpServer.serveEffect(), Effect.provideService(HttpServer.HttpServer, server))
      yield* Console.log("Opening consent in your browser. Select a dedicated QuickBooks sandbox company only.")
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const opened = yield* spawner.spawn(
        ChildProcess.make("xdg-open", [authorizationUrl], {
          stdin: "ignore",
          stdout: "ignore",
          stderr: "ignore"
        })
      )
      if ((yield* opened.exitCode) !== 0) return yield* failure("Could not open the consent URL.")
      return yield* Deferred.await(callback).pipe(Effect.timeout("5 minutes"))
    },
    Effect.scoped,
    Effect.mapError(() => failure("Sandbox authorization callback was not received."))
  )

/**
 * Run the sandbox scenario only after explicit opt-in and loopback validation.
 *
 * @category programs
 */
export const runQuickBooksSandbox = Effect.fnUntraced(
  function* (input: {
    readonly redirectUri: string
    readonly confirm: boolean
  }): Effect.fn.Return<void, CommandFailed, Scope.Scope | ChildProcessSpawner.ChildProcessSpawner> {
    if (!input.confirm) return yield* failure("Pass --confirm to authorize the sandbox write and disconnect.")
    const redirect = yield* Effect.fromOption(sandboxRedirect(input.redirectUri)).pipe(
      Effect.mapError(() =>
        failure("Use the exact registered HTTP loopback redirect URI with an explicit port and path.")
      )
    )
    const clientId = yield* readSecret("op://BEEP_SECRETS/Intuit Quickbooks Sandbox API Credentials/CLIENT_ID")
    const clientSecret = yield* readSecret("op://BEEP_SECRETS/Intuit Quickbooks Sandbox API Credentials/credential")
    const config = QuickBooksOAuthConfig.make({
      environment: QuickBooksEnvironment.Enum.Sandbox,
      redirectUri: input.redirectUri,
      clientId,
      clientSecret
    })
    const now = yield* DateTime.now
    yield* Console.log(
      `QuickBooks sandbox acceptance — ${DateTime.formatIso(now)} — minor version ${DEFAULT_MINOR_VERSION}`
    )
    const context = yield* Layer.build(
      FetchHttpClient.layer.pipe(Layer.provide(Layer.succeed(FetchHttpClient.RequestInit, { redirect: "error" })))
    )
    yield* sandboxScenario({ config, consent: loopbackConsent(redirect), report: Console.log }).pipe(
      Effect.provideContext(context)
    )
  },
  Effect.scoped,
  Effect.withTracerEnabled(false)
)

/**
 * Binds the Website app to Cloudflare when the first request loads this module.
 *
 * @packageDocumentation
 */

import { env, waitUntil } from "cloudflare:workers"

import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as HttpClient from "effect/http/HttpClient"

import { BetterAuth, loopbackIssuer } from "@beep/better-auth/BetterAuth"
import { D1 } from "@beep/d1/D1"

import { withAuthReference } from "@inventory/access-host/AuthReference"
import { AccessLive } from "@inventory/access-host/Host"
import { integrationSwitches } from "@inventory/access-host/IntegrationStage"
import { OrganizationRecordsD1 } from "@inventory/access-host/OrganizationRecordsD1"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { localPasskeySite, signIn } from "@inventory/access-host/SignIn"
import { Invariant } from "@inventory/kernel/Invariant"

import { AddressLimit, CounterFailed } from "./AddressLimit.service.ts"
import { makeApp, toTracedServe } from "./App.layer.ts"
import { ComparisonFeedSettings } from "./ComparisonFeed.config.ts"
import { demoMailbox } from "./DemoMail.layer.ts"
import { liveReadsOn } from "./MemberSocket.layer.ts"
import { Models, inMemoryHost } from "./Models.service.ts"
import { OfflineImportSetting } from "./OfflineImport.config.ts"
import { profileMailbox } from "./ProfileMail.layer.ts"
import { RequestTelemetry } from "./RequestTelemetry.service.ts"
import { previewMail } from "./SignInCodeDelivery.layer.ts"
import { collector } from "./Telemetry.layer.ts"
import { turnstileFrame } from "./TurnstileFrame.rules.ts"
import { UsernameDirectoryMemory, usernameDirectoryOver } from "./UsernameDirectory.layer.ts"
import { socketEnds } from "./WorkerSocket.rules.ts"

/**
 * Keeps the request alive until its post-response work settles.
 *
 * @category programs
 */
export const afterResponse = waitUntil

/** The models in this Worker's memory, their live reads served on workerd's sockets. */
const modelsHere = () => {
  const { models, settled } = inMemoryHost()
  return { models: liveReadsOn(socketEnds).pipe(Layer.provide(models)), settled }
}

/**
 * Builds the Website's router and tracing on its Cloudflare bindings.
 *
 * @category constructors
 */
export const makeWorkerApp = (afterAnswer: (work: Effect.Effect<void>) => void) => {
  const settings = ConfigProvider.layer(ConfigProvider.fromUnknown(env))

  // With the MODEL binding, the app uses the model Worker. Plain Vite runs without that binding and hosts the
  // models in memory. The in-memory host's background work runs under waitUntil after each response.
  const { models, settled } = O.match(O.fromUndefinedOr(env.MODEL), {
    onSome: (binding) => ({
      models: Models.overBinding({
        fetch: binding.fetch.bind(binding),
        siteIssuer: O.match(S.decodeUnknownOption(S.URLFromString)(env.BETTER_AUTH_URL), {
          onNone: () => loopbackIssuer,
          onSome: (url) => url.origin
        })
      }),
      settled: Effect.void
    }),
    onNone: () =>
      import.meta.env.DEV
        ? modelsHere()
        : {
            models: Invariant.make({ message: "The site's Worker has no binding to the model's Worker (MODEL)." }).pipe(
              Effect.die,
              Layer.effect(Models)
            ),
            settled: Effect.void
          }
  })

  const trial = O.map(O.fromUndefinedOr(env.AUTH_DATABASE), (hyperdrive) =>
    Effect.map(
      Effect.all(
        { module: Effect.promise(() => import("./AuthTrial.layer.ts")), http: HttpClient.HttpClient },
        { concurrency: 1 }
      ),
      ({ module, http }) => module.trialSite({ bindings: env, hyperdrive, http })
    )
  )
  const usernameDirectory = O.match(O.fromUndefinedOr(env.MODEL), {
    onSome: usernameDirectoryOver,
    onNone: () => (import.meta.env.DEV ? UsernameDirectoryMemory : Layer.empty)
  })
  // The integration stage's test keys and plugin routes belong to its trial alone (AuthTrial.layer.ts reads them there):
  // a Worker without the trial's database that carries either is refused at its first request.
  const switches = integrationSwitches({
    baseURL: env.BETTER_AUTH_URL,
    sitekey: env.AUTH_TURNSTILE_SITE_KEY,
    secret: env.AUTH_TURNSTILE_SECRET,
    pluginRoutes: env.AUTH_TRIAL_PLUGIN_ROUTES
  })
  const ordinarySite = Result.match(switches, {
    onFailure: () => false,
    onSuccess: ({ testKeys, pluginRoutes }) => !testKeys && !pluginRoutes
  })
  const profile = profileMailbox(env)
  const codes = previewMail(env)
  const mailbox = demoMailbox(env)
  const demoEnabled = O.isSome(mailbox)
  // A local HTTPS site offers passkeys as the review site does, so a person can sign an agent's proposal there.
  const passkeysOffered =
    demoEnabled || S.decodeUnknownOption(S.URLFromString)(env.BETTER_AUTH_URL).pipe(localPasskeySite, O.isSome)
  const regularAuth = HttpClient.HttpClient.pipe(
    Effect.map((http) =>
      signIn({
        database: env.DB,
        production: import.meta.env.PROD,
        backgroundTasks: O.some(waitUntil),
        rateLimit: true,
        signInCodes: O.map(codes, (open) => open(http)),
        profile: O.map(profile, (mail) => mail.open(http)),
        demo: O.map(mailbox, (open) => open(http)),
        // Better Auth's OpenAPI document is available only beside the development reference page.
        configureReference: import.meta.env.DEV ? withAuthReference : identity
      })
    ),
    Layer.unwrap,
    Layer.provide(FetchHttpClient.layer)
  )
  const auth = O.match(trial, {
    onNone: () =>
      ordinarySite
        ? regularAuth
        : Invariant.make({
            message: "Only the integration stage's trial may carry its test keys or plugin routes."
          }).pipe(Effect.die, Layer.effect(BetterAuth)),
    onSome: (site) =>
      site.pipe(
        Effect.map(({ auth }) => auth),
        Layer.unwrap,
        Layer.provide(FetchHttpClient.layer)
      )
  })

  // The authentication trial has no offline part. A site for demo invitations prepares no browser, and lets one
  // prepared before it became one finish its draft.
  const offline =
    import.meta.env.PROD && O.isNone(trial)
      ? {
          offered: !demoEnabled && OfflineImportSetting.isOn(env.OFFLINE_IMPORT),
          feed: ComparisonFeedSettings.decodeJsonOption(env.INVENTORY_FEED)
        }
      : undefined

  const app = makeApp({
    access: (build) =>
      O.match(trial, {
        onNone: () =>
          AccessLive({
            ...build,
            emailCode: O.isSome(codes),
            profile: O.map(profile, (mail) => mail.recipient),
            demoLinks: demoEnabled,
            offlineImport: offline?.offered === true,
            passkey: passkeysOffered
          }),
        onSome: (site) =>
          site.pipe(
            Effect.map(({ access }) => access(build)),
            Layer.unwrap,
            Layer.provide(FetchHttpClient.layer)
          )
      }),
    database: D1.layer({ db: env.DB }),
    // Sign-in: the actor comes from the session cookie (@inventory/access-host), and Better Auth answers /api/auth/*.
    identity: SessionIdentityLive.pipe(Layer.provide(OrganizationRecordsD1)),
    purchasing: env.PURCHASING,
    auth: auth.pipe(Layer.provide(usernameDirectory)),
    production: import.meta.env.PROD,
    docs: import.meta.env.DEV,
    offline,
    // The coarse limit in front of sign-in and the model, on the rate-limit binding (30 a minute for each address).
    // The binding answers with the platform's promise: taken in here, and a failure of it lets the request on.
    limit: AddressLimit.counting((key) =>
      Effect.tryPromise({
        try: () => env.ABUSE_LIMIT.limit({ key }),
        catch: (cause) => CounterFailed.make({ cause })
      }).pipe(Effect.map((counted) => counted.success))
    ),
    // The one place the Worker's fetch is chosen: the collector's exporters and the browser's batches go through it.
    http: FetchHttpClient.layer,
    models,
    // The one session lookup, which the identity and the in-memory models share.
    sessions: SessionLookupLive
  }).pipe(Layer.provide(settings))

  const traced = toTracedServe({
    app,
    telemetry: RequestTelemetry.layer.pipe(
      Layer.provide(collector({ production: import.meta.env.PROD })),
      Layer.provide(FetchHttpClient.layer),
      Layer.provide(settings)
    ),
    afterAnswer: (work) =>
      Effect.sync(() => afterAnswer(Effect.all([work, settled], { concurrency: 2, discard: true })))
  })
  return {
    ...traced,
    serve: (request: Request) =>
      new URL(request.url).pathname === "/api/sign-in-challenge"
        ? Effect.sync(() => turnstileFrame(request, env.AUTH_TURNSTILE_SITE_KEY))
        : traced.serve(request)
  }
}

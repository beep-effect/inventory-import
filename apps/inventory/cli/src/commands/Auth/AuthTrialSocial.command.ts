/**
 * Hosted social sign-in and Google One Tap checks on the deployed integration stage: SignInFeatures exposure,
 * strict SPA Content-Security-Policy and Cross-Origin-Opener-Policy headers, headless Chromium Google/Microsoft
 * authorize redirects and refusal banners, Google Identity Services One Tap script execution without CSP/COEP errors,
 * and deployed invalid-callback / invalid-One-Tap refusals leaving stored Neon users unchanged.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { CredentialsFromEnv as cloudflareCredentials } from "@distilled.cloud/cloudflare/Credentials"
import { CredentialsFromEnv as neonCredentials } from "@distilled.cloud/neon/Credentials"
import type { ConsoleMessage, Page, Response } from "playwright-core"

import { SignedOut } from "@inventory/access-contract/Session/SessionState.read"

import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { step } from "../Journey/Journey.service.ts"
import {
  interceptRedirect,
  openBrowserContext,
  signInOnScreen,
  signOutAccountMenu,
  submitAndWaitPost
} from "./TrialBrowser.task.ts"
import {
  decoded,
  hasSessionCookie,
  holds,
  kept,
  launchTrialChromium,
  locationOf,
  reviewer,
  send,
  trialOrigin
} from "./TrialSite.task.ts"
import { countAllUsersOnBranch, verifiedTrialBranch } from "./TrialStageDb.task.ts"

const gsiClientUrl = "https://accounts.google.com/gsi/client"
const socialRefusedAlert =
  "That provider did not sign you in. Sign in with your password, or use an account whose address is already verified here."
const reviewerMenuButton = /^Trial reviewer\. Theme and sign out$/
const expectedStaticCsp =
  "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://accounts.google.com/gsi/; frame-src 'self' https://accounts.google.com/gsi/; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"

const hasGsiPrompt = (page: Page) =>
  page.evaluate(() => {
    const root = Reflect.get(globalThis, "google")
    const accounts = root && typeof root === "object" ? Reflect.get(root, "accounts") : false
    const id = accounts && typeof accounts === "object" ? Reflect.get(accounts, "id") : false
    return typeof (id && typeof id === "object" ? Reflect.get(id, "prompt") : false) === "function"
  })

const verifySessionFeatures = Effect.fn("AuthTrialSocial.verifySessionFeatures")(function* (input: {
  readonly origin: string
  readonly googleClientId: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/identity/session",
    status: 200,
    what: "Reading /api/v1/identity/session features"
  })
  const session = yield* decoded({
    response,
    schema: SignedOut,
    what: "Decoding /api/v1/identity/session features"
  })
  yield* holds({
    ok: O.contains(session.features.googleClientId, Redacted.value(input.googleClientId)),
    message: "Session features did not advertise the configured GOOGLE_CLIENT_ID."
  })
  yield* holds({
    ok: O.contains(session.features.microsoft, true),
    message: "Session features did not advertise Microsoft sign-in."
  })
})

const verifyDeployedHeaders = Effect.fn("AuthTrialSocial.verifyDeployedHeaders")(function* (
  origin: string
): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const pageResponse = yield* send({
    origin,
    method: "GET",
    path: "/",
    status: 200,
    headers: { accept: "text/html" },
    what: "Reading deployed SPA security headers at /"
  })
  const expectedHeaders = [
    ["content-security-policy", expectedStaticCsp],
    ["cross-origin-opener-policy", "same-origin-allow-popups"],
    ["cross-origin-embedder-policy", "require-corp"],
    ["cross-origin-resource-policy", "same-origin"],
    ["x-frame-options", "DENY"]
  ] as const
  for (const [headerName, expectedValue] of expectedHeaders) {
    const actual = R.get(pageResponse.headers, headerName)
    yield* holds({
      ok: O.contains(actual, expectedValue),
      message: `Deployed / returned ${headerName} "${O.getOrElse(actual, () => "<missing>")}" instead of "${expectedValue}".`
    })
  }
})

const verifySocialStart = Effect.fn("AuthTrialSocial.verifySocialStart")(function* (input: {
  readonly origin: string
  readonly page: Page
  readonly providerName: "google" | "microsoft"
  readonly buttonName: string
  readonly expectedOrigin: string
  readonly expectedPath: string
  readonly clientId: Redacted.Redacted<string>
  readonly logTag: string
}): Effect.fn.Return<void, CommandFailed> {
  const parsed = yield* interceptRedirect({
    page: input.page,
    urlPattern: `${input.expectedOrigin}${input.expectedPath}**`,
    marker: `${input.providerName} authorize reached`,
    registerError: `Could not register ${input.providerName} OAuth intercept.`,
    interceptError: `Browser did not follow ${input.providerName} OAuth authorize redirect.`,
    fulfillError: `Could not fulfill intercepted ${input.providerName} authorize redirect.`,
    waitUrlError: `Browser did not arrive at ${input.providerName} authorize URL.`,
    markerError: `Intercepted ${input.providerName} authorize marker did not render.`,
    trigger: Effect.gen(function* () {
      const [answered] = yield* submitAndWaitPost({
        page: input.page,
        pathname: "/api/auth/sign-in/social",
        buttonName: input.buttonName,
        responseError: `${input.buttonName} /api/auth/sign-in/social did not answer.`,
        clickError: `Could not click "${input.buttonName}".`
      })
      yield* holds({
        ok: answered.status() === 200,
        message: `${input.buttonName} /api/auth/sign-in/social returned HTTP ${answered.status()} instead of 200.`
      })
    })
  })
  const expectedRedirectUri = `${input.origin}/api/auth/callback/${input.providerName}`
  const hasState = O.fromNullishOr(parsed.searchParams.get("state")).pipe(O.exists(Str.isNonEmpty))
  const hasCodeChallenge = O.fromNullishOr(parsed.searchParams.get("code_challenge")).pipe(O.exists(Str.isNonEmpty))
  yield* holds({
    ok:
      parsed.origin === input.expectedOrigin &&
      parsed.pathname === input.expectedPath &&
      parsed.searchParams.get("client_id") === Redacted.value(input.clientId) &&
      parsed.searchParams.get("redirect_uri") === expectedRedirectUri &&
      hasState &&
      hasCodeChallenge,
    message: `${input.buttonName} authorize URL (${parsed.origin}${parsed.pathname}) missed expected client_id, redirect_uri, state, or code_challenge.`
  })
  yield* Console.log(
    `Screen [${input.logTag}]: clicked "${input.buttonName}", observed POST /api/auth/sign-in/social HTTP 200 and redirect to ${input.expectedOrigin}${input.expectedPath} with configured client_id, ${expectedRedirectUri}, state, and code_challenge.`
  )
})

const walkSocialScreens = Effect.fn("AuthTrialSocial.walkSocialScreens")(function* (input: {
  readonly origin: string
  readonly googleClientId: Redacted.Redacted<string>
  readonly microsoftClientId: Redacted.Redacted<string>
  readonly reviewerPassword: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed | Config.ConfigError> {
  yield* Effect.gen(function* () {
    const browser = yield* launchTrialChromium("Could not launch Chromium for social sign-in walkthrough.")
    const page = yield* openBrowserContext(browser)
    let gsiStatus = 0
    const cspErrors: Array<string> = []
    const pageErrors: Array<string> = []
    page.on("response", (response: Response) => {
      if (response.url() === gsiClientUrl) gsiStatus = response.status()
    })
    page.on("pageerror", (cause: Error) => {
      pageErrors.push(cause.message)
    })
    page.on("console", (message: ConsoleMessage) => {
      if (message.type() !== "error") return
      const text = message.text()
      if (/Content Security Policy|Refused to |Cross-Origin-(Embedder|Opener|Resource)-Policy/i.test(text)) {
        cspErrors.push(text)
      }
    })

    yield* step("Could not open the deployed sign-in page in Chromium.")(() => page.goto(input.origin))
    yield* step('The "Sign in with Google" button did not appear.')(() =>
      page.getByRole("button", { name: "Sign in with Google", exact: true }).waitFor()
    )
    yield* step('The "Sign in with Microsoft" button did not appear.')(() =>
      page.getByRole("button", { name: "Sign in with Microsoft", exact: true }).waitFor()
    )

    let gisReady = false
    for (let attempt = 0; attempt < 60; attempt += 1) {
      const promptDefined = yield* step("Could not inspect Google One Tap script readiness in the browser.")(() =>
        hasGsiPrompt(page)
      )
      if (gsiStatus === 200 && promptDefined) {
        gisReady = true
        break
      }
      yield* Duration.millis(250).pipe(Effect.sleep)
    }
    yield* holds({
      ok: gisReady,
      message: `Google Identity Services script did not become ready (status=${gsiStatus}).`
    })
    yield* holds({
      ok: cspErrors.length === 0 && pageErrors.length === 0,
      message: `Browser reported CSP/COEP or uncaught page errors: ${[...cspErrors, ...pageErrors].join("; ")}`
    })
    yield* Console.log(
      `Screen [social-one-tap-gis]: loaded ${gsiClientUrl} (HTTP 200) with window.google.accounts.id.prompt mounted and 0 CSP/COEP or page errors.`
    )

    yield* verifySocialStart({
      origin: input.origin,
      page,
      providerName: "google",
      buttonName: "Sign in with Google",
      expectedOrigin: "https://accounts.google.com",
      expectedPath: "/o/oauth2/v2/auth",
      clientId: input.googleClientId,
      logTag: "social-google-start"
    })

    yield* step("Could not reload the sign-in screen for Microsoft authorize check.")(() => page.goto(input.origin))
    yield* step('The "Sign in with Microsoft" button did not reappear.')(() =>
      page.getByRole("button", { name: "Sign in with Microsoft", exact: true }).waitFor()
    )
    yield* verifySocialStart({
      origin: input.origin,
      page,
      providerName: "microsoft",
      buttonName: "Sign in with Microsoft",
      expectedOrigin: "https://login.microsoftonline.com",
      expectedPath: "/common/oauth2/v2.0/authorize",
      clientId: input.microsoftClientId,
      logTag: "social-microsoft-start"
    })

    for (const errorCode of ["signup_disabled", "account_not_linked"] as const) {
      yield* step(`Could not open ?error=${errorCode} on the sign-in screen.`)(() =>
        page.goto(`${input.origin}/?error=${errorCode}`)
      )
      const alert = page.getByRole("alert").filter({ hasText: socialRefusedAlert })
      yield* step(`Social sign-in refusal alert did not appear for ?error=${errorCode}.`)(() => alert.waitFor())
      yield* step(`Password form disappeared on ?error=${errorCode}.`)(() =>
        page.getByLabel("Email or username", { exact: true }).waitFor()
      )
    }
    yield* Console.log(
      `Screen [social-refusal-alert]: ?error=signup_disabled and ?error=account_not_linked both displayed "${socialRefusedAlert}" while keeping the sign-in form active.`
    )

    yield* step("Could not reload the sign-in screen after One Tap initialization.")(() => page.goto(input.origin))
    yield* signInOnScreen({ page, email: reviewer, password: input.reviewerPassword })
    yield* step("Signing in as Trial reviewer did not open the signed-in shell after One Tap mounted.")(() =>
      page.getByRole("button", { name: reviewerMenuButton }).waitFor({ timeout: 30_000 })
    )
    yield* signOutAccountMenu({ page, menuButton: reviewerMenuButton })
    yield* holds({
      ok: cspErrors.length === 0 && pageErrors.length === 0,
      message: `Browser reported CSP/COEP or uncaught page errors during social walkthrough: ${[...cspErrors, ...pageErrors].join("; ")}`
    })
    yield* Console.log(
      'Screen [social-form-after-one-tap]: sign-in form stayed active alongside Google One Tap, signed in as "Trial reviewer", and signed back out cleanly.'
    )
  }).pipe(Effect.scoped)
})

const verifyApiRefusals = Effect.fn("AuthTrialSocial.verifyApiRefusals")(function* (input: {
  readonly origin: string
  readonly connection: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const usersBefore = yield* countAllUsersOnBranch(input.connection)
  for (const provider of ["google", "microsoft"] as const) {
    const rejected = yield* send({
      origin: input.origin,
      method: "GET",
      path: `/api/auth/callback/${provider}?code=invalid&state=invalid`,
      status: 302,
      what: `Refusing invalid ${provider} OAuth callback state`
    })
    const location = locationOf(rejected)
    yield* holds({
      ok:
        O.exists(location, Str.includes("error=")) &&
        !hasSessionCookie(kept({ held: Cookies.empty, response: rejected })),
      message: `Invalid ${provider} callback state was not refused with an error redirect or set a session cookie.`
    })
  }
  const invalidOneTap = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/one-tap/callback",
    status: 400,
    body: { idToken: "not-a-valid-token" },
    what: "Refusing invalid Google One Tap ID token"
  })
  yield* holds({
    ok: !hasSessionCookie(kept({ held: Cookies.empty, response: invalidOneTap })),
    message: "Invalid /api/auth/one-tap/callback set a session cookie."
  })
  const usersAfter = yield* countAllUsersOnBranch(input.connection)
  yield* holds({
    ok: usersAfter === usersBefore,
    message: `Refused social callbacks changed stored Neon user count (${usersBefore} -> ${usersAfter}).`
  })
})

const run = Effect.gen(function* () {
  const stage = yield* verifiedTrialBranch({ accessOnly: false })
  const origin = yield* trialOrigin
  const googleClientId = yield* Config.Redacted("GOOGLE_CLIENT_ID")
  const microsoftClientId = yield* Config.Redacted("MICROSOFT_CLIENT_ID")
  const reviewerPassword = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")

  yield* verifySessionFeatures({ origin, googleClientId })
  yield* verifyDeployedHeaders(origin)
  yield* walkSocialScreens({
    origin,
    googleClientId,
    microsoftClientId,
    reviewerPassword
  })
  yield* verifyApiRefusals({ origin, connection: stage.connection })
  yield* Console.log(
    "Verified SignInFeatures, Google/Microsoft OAuth redirects, One Tap GIS headers and non-blocking sign-in form, social refusal banners, and deployed callback refusals."
  )
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Verify Google, Microsoft, and Google One Tap features, headers, browser flows, and deployed callback refusals
 * against the deployed integration stage.
 *
 * @category commands
 */
export const authTrialSocialCommand = Command.make("trial-social", {}, () => run).pipe(
  Command.provide(Layer.mergeAll(FetchHttpClient.layer, cloudflareCredentials, neonCredentials)),
  Command.withDescription("Check step 9's Google, Microsoft, and One Tap routes, headers, and screens on the stage"),
  example({
    does: "Runs the hosted Google, Microsoft, and One Tap header, redirect, screen, and refusal checks"
  })
)

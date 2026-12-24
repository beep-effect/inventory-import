/**
 * Shared Playwright helpers for driving hosted sign-in and account dialogs in headless Chromium.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Browser, Locator, Page, Response, Route } from "playwright-core"
import { chromium } from "playwright-core"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import type { CommandFailed } from "../../Cli.errors.ts"
import { step } from "../Journey/Journey.service.ts"
import { failed, retryAfterDelay } from "./TrialSite.task.ts"

/**
 * Launch headless Chromium from `CHROME_PATH` for live integration stage checks, closing it on scope release.
 *
 * @category programs
 */
export const launchTrialChromium = Effect.fn("TrialBrowser.launchTrialChromium")(function* (
  refusal: string
): Effect.fn.Return<Browser, CommandFailed | Config.ConfigError, Scope.Scope> {
  const executablePath = yield* Config.String("CHROME_PATH")
  return yield* Effect.acquireRelease(
    step(refusal)(() => chromium.launch({ executablePath, args: ["--no-sandbox"] })),
    (opened) => Effect.promise(() => opened.close())
  )
})

const maxSignInAttempts = 3

const ParsedUrl = S.URLFromString.pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/**
 * Only Stripe's hosted page and its embedded form may offer the trial button.
 *
 * @category programs
 */
export const stripeCheckoutFrames = <F extends { readonly url: () => string }>(
  frames: ReadonlyArray<F>
): ReadonlyArray<F> => A.filter(frames, (frame) => /^https:\/\/(?:checkout|js)\.stripe\.com\//.test(frame.url()))

/**
 * Wait until the mounted Turnstile challenge iframe populates its non-empty response input.
 *
 * @category programs
 */
export const waitForChallenge = Effect.fn("TrialBrowser.waitForChallenge")(function* (
  page: Page
): Effect.fn.Return<void, CommandFailed> {
  const iframe = page.locator("iframe[data-sign-in-verification]")
  yield* step("The Turnstile verification iframe did not appear on the sign-in screen.")(() =>
    iframe.waitFor({ state: "attached", timeout: 30_000 })
  )
  const field = page.frameLocator("iframe[data-sign-in-verification]").locator('input[name="cf-turnstile-response"]')
  let fieldSeen = false
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const value = yield* step("Could not read the Turnstile response field.")(() =>
      field.inputValue({ timeout: 1_000 })
    ).pipe(Effect.option)
    if (O.isSome(value)) {
      fieldSeen = true
      if (Str.isNonEmpty(value.value)) return
    }
    yield* Duration.millis(250).pipe(Effect.sleep)
  }
  return yield* failed(
    fieldSeen
      ? "The Turnstile verification field appeared but stayed empty for 30 seconds."
      : "The Turnstile verification iframe loaded but never mounted input[name=cf-turnstile-response] within 30 seconds."
  )
})

/**
 * Click `buttonName` and wait concurrently for a `POST` response on `pathname` within 30 seconds.
 *
 * @category programs
 */
export const submitAndWaitPost = (input: {
  readonly page: Page
  readonly pathname: string
  readonly buttonName: string | RegExp
  readonly responseError: string
  readonly clickError: string
}): Effect.Effect<readonly [Response, void], CommandFailed> =>
  Effect.all(
    [
      step(input.responseError)(() =>
        input.page.waitForResponse(
          (response: Response) =>
            new URL(response.url()).pathname === input.pathname && response.request().method() === "POST",
          { timeout: 30_000 }
        )
      ),
      step(input.clickError)(() => input.page.getByRole("button", { name: input.buttonName, exact: true }).click())
    ],
    { concurrency: 2 }
  )

/**
 * Fill the password sign-in form, wait for the Turnstile response token, and submit with rate-limit retries.
 *
 * @category programs
 */
export const signInOnScreen = Effect.fn("TrialBrowser.signInOnScreen")(function* (input: {
  readonly page: Page
  readonly email: string
  readonly password: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed> {
  const emailField = input.page.getByLabel("Email or username", { exact: true })
  const passwordField = input.page.getByLabel("Password", { exact: true })
  yield* step("The sign-in email field did not appear.")(() => emailField.waitFor())
  yield* step("The sign-in email field could not be filled.")(() => emailField.fill(input.email))
  yield* step("The sign-in password field could not be filled.")(() =>
    passwordField.fill(Redacted.value(input.password))
  )
  for (let attempt = 0; attempt < maxSignInAttempts; attempt += 1) {
    yield* waitForChallenge(input.page)
    const [response] = yield* submitAndWaitPost({
      page: input.page,
      pathname: "/api/auth/sign-in/email",
      buttonName: /^Sign in( Last used)?$/,
      responseError: "The browser sign-in request did not answer.",
      clickError: "Could not submit the browser sign-in form."
    })
    if (response.status() !== 429) return
    const headers = yield* step("Could not read the rate-limit response headers.")(() => response.allHeaders())
    yield* retryAfterDelay(headers).pipe(Effect.sleep)
  }
  return yield* failed("Browser sign-in remained rate-limited after retries.")
})

/**
 * Sign out of all browser accounts from the sidebar account menu and wait for the sign-in screen to reappear.
 *
 * @category programs
 */
export const signOutAccountMenu = Effect.fn("TrialBrowser.signOutAccountMenu")(function* (input: {
  readonly page: Page
  readonly menuButton: RegExp
}): Effect.fn.Return<void, CommandFailed> {
  yield* step("Could not open the account menu.")(() =>
    input.page.getByRole("button", { name: input.menuButton }).click()
  )
  yield* step("Could not sign out from the account menu.")(() =>
    input.page.getByRole("menuitem", { name: "Sign out of all accounts on this browser", exact: true }).click()
  )
  yield* step("Signing out did not return the browser to the sign-in screen.")(() =>
    input.page.getByLabel("Email or username", { exact: true }).waitFor()
  )
})

/**
 * Open Security from the account menu or from the organization setup page.
 *
 * @category programs
 */
export const openSecurity = Effect.fn("TrialBrowser.openSecurity")(function* (input: {
  readonly page: Page
  readonly menuButton?: RegExp
  readonly item: string
}): Effect.fn.Return<Locator, CommandFailed> {
  const { page, menuButton, item } = input
  if (menuButton !== undefined) {
    yield* step("Could not open the account menu.")(() => page.getByRole("button", { name: menuButton }).click())
  }
  yield* step("Could not open Settings.")(() =>
    page.getByRole(menuButton === undefined ? "link" : "menuitem", { name: "Settings", exact: true }).click()
  )
  yield* step("Could not open Security.")(() => page.getByRole("link", { name: "Security", exact: true }).click())
  const panel = page.getByRole("region", { name: item, exact: true })
  yield* step(`Security did not show ${item}.`)(() => panel.waitFor())
  return panel
})

/**
 * Return to the signed-in home page after checking Security.
 *
 * @category programs
 */
export const leaveSecurity = Effect.fn("TrialBrowser.leaveSecurity")(function* (
  page: Page
): Effect.fn.Return<void, CommandFailed> {
  yield* step("Could not leave Settings.")(() => page.getByRole("link", { name: "Back to Inventory" }).click())
  yield* step("Security stayed open.")(() =>
    page.getByRole("link", { name: "Security", exact: true }).waitFor({ state: "hidden" })
  )
})

/**
 * Open a fresh Playwright browser context and page, closing the context when the scope closes.
 *
 * @category programs
 */
export const openBrowserContext = Effect.fn("TrialBrowser.openBrowserContext")(function* (
  browser: Browser
): Effect.fn.Return<Page, CommandFailed, Scope.Scope> {
  const context = yield* Effect.acquireRelease(
    step("Could not create Chromium browser context.")(() => browser.newContext()),
    (opened) => Effect.promise(() => opened.close())
  )
  return yield* step("Could not open browser page.")(() => context.newPage())
})

/**
 * Intercept a one-shot external navigation matching `urlPattern`, fulfill it with a local marker page, and return the
 * parsed destination URL after Chromium arrives there.
 *
 * @category programs
 */
export const interceptRedirect = Effect.fn("TrialBrowser.interceptRedirect")(function* (input: {
  readonly page: Page
  readonly urlPattern: string
  readonly marker: string
  readonly trigger: Effect.Effect<void, CommandFailed>
  readonly registerError: string
  readonly interceptError: string
  readonly fulfillError: string
  readonly waitUrlError: string
  readonly markerError: string
}): Effect.fn.Return<URL, CommandFailed> {
  const interceptedRoute = yield* Deferred.make<Route>()
  yield* step(input.registerError)(() =>
    input.page.route(
      input.urlPattern,
      (route) => {
        Deferred.doneUnsafe(interceptedRoute, Effect.succeed(route))
      },
      { times: 1 }
    )
  )
  yield* input.trigger
  const intercepted = yield* Deferred.await(interceptedRoute).pipe(
    Effect.timeoutOption("30 seconds"),
    Effect.flatMap(Effect.fromOption),
    Effect.mapError(() => failed(input.interceptError))
  )
  yield* step(input.fulfillError)(() =>
    intercepted.fulfill({
      status: 200,
      contentType: "text/html",
      body: `<html><body>${input.marker}</body></html>`
    })
  )
  yield* step(input.waitUrlError)(() => input.page.waitForURL(input.urlPattern, { timeout: 30_000 }))
  yield* step(input.markerError)(() => input.page.getByText(input.marker).waitFor())
  return yield* ParsedUrl.decodeUnknownOption(input.page.url()).pipe(
    Effect.fromOption,
    Effect.mapError(() => failed(input.waitUrlError))
  )
})

/**
 * On the deployed integration stage, in Chromium with a virtual authenticator (Chrome DevTools' WebAuthn
 * domain): the seeded reviewer adds a passkey on the stage's exact host, signs in with it after signing out, and
 * removes it. Requests go from the command with the cookies it holds; the browser, on a page of the stage's own
 * origin, performs only the WebAuthn ceremonies, so the credential is bound to the stage's exact host.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"
import * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { JSHandle, Page } from "playwright-core"
import { chromium } from "playwright-core"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { step } from "../Journey/Journey.service.ts"
import { decoded, failed, holds, kept, reviewer, send, signIn, trialOrigin } from "./TrialSite.task.ts"

/** The options text a ceremony starts from, as the stage answered it. */
const optionsText = (input: { readonly response: HttpClientResponse.HttpClientResponse; readonly what: string }) =>
  input.response.text.pipe(Effect.mapError(() => failed(`${input.what} returned no readable options.`)))

/** The options text as a quoted string literal, so page source can carry it without reading it as code. */
const quoted = (input: { readonly options: string; readonly what: string }) =>
  S.encodeEffect(S.fromJsonString(S.String))(input.options).pipe(
    Effect.mapError(() => failed(`${input.what} could not be passed to the page.`))
  )

/** A credential's JSON form, as the stage verifies it; `null` when the authenticator made none. */
const credentialJson = (handle: JSHandle) =>
  step("The page could not read the passkey.")(() =>
    handle.evaluate((credential) => (credential instanceof PublicKeyCredential ? credential.toJSON() : null))
  )

/**
 * Run a WebAuthn ceremony in the page. The ceremony is page source, evaluated by Chromium, which waits for the
 * page's own Promise; the command sees only the handle it settles to.
 */
const ceremony = Effect.fn("AuthTrialPasskey.ceremony")(function* (input: {
  readonly page: Page
  readonly source: (literal: string) => string
  readonly options: string
  readonly refusal: string
}): Effect.fn.Return<unknown, CommandFailed> {
  const literal = yield* quoted({ options: input.options, what: "The passkey options" })
  const credential = yield* step(input.refusal)(() => input.page.evaluateHandle(input.source(literal)))
  return yield* credentialJson(credential)
})

/** Make a credential in the page from the stage's registration options, as the JSON the stage verifies. */
const created = (input: { readonly page: Page; readonly options: string }) =>
  ceremony({
    ...input,
    source: (literal) =>
      `navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(JSON.parse(${literal})) })`,
    refusal: "The virtual authenticator could not make a passkey."
  })

/** Sign the stage's authentication options with the passkey in the page, as the JSON the stage verifies. */
const asserted = (input: { readonly page: Page; readonly options: string }) =>
  ceremony({
    ...input,
    source: (literal) =>
      `navigator.credentials.get({ publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(JSON.parse(${literal})) })`,
    refusal: "The virtual authenticator could not sign in with the passkey."
  })

/** The passkeys the session's user holds, as the stage lists them. */
const Passkeys = S.Array(S.Struct({ id: S.String }))

/** The session the passkey opened, as far as the check reads it. */
class PasskeySession extends S.Opaque<PasskeySession, { readonly brand: unique symbol }>()(
  S.Struct({
    user: S.Struct({ id: S.String }).pipe(S.annotateKey({ description: "Whom the session signs in" }))
  }).pipe($I.annotate("PasskeySession", { description: "The session a passkey sign-in on the stage opens" }))
) {}

export declare namespace PasskeySession {
  /**
   * The session as Better Auth answers it.
   *
   * @category models
   */
  export interface Encoded {
    readonly user: { readonly id: string }
  }
}

/** Chromium on a page of the stage's own origin, with a virtual authenticator that verifies its user. */
const authenticatorPage = Effect.fn("AuthTrialPasskey.authenticatorPage")(function* (input: {
  readonly origin: string
}): Effect.fn.Return<Page, CommandFailed | Config.ConfigError, Scope.Scope> {
  const executablePath = yield* Config.String("CHROME_PATH")
  const browser = yield* Effect.acquireRelease(
    step("Chromium did not start.")(() => chromium.launch({ executablePath, args: ["--no-sandbox"] })),
    (opened) => Effect.promise(() => opened.close())
  )
  const context = yield* step("Chromium could not open a context.")(() => browser.newContext())
  const page = yield* step("Chromium could not open a page.")(() => context.newPage())
  const devtools = yield* step("Chromium refused its DevTools session.")(() => context.newCDPSession(page))
  yield* step("Chromium refused the WebAuthn domain.")(() => devtools.send("WebAuthn.enable"))
  yield* step("Chromium could not add a virtual authenticator.")(() =>
    devtools.send("WebAuthn.addVirtualAuthenticator", {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true
      }
    })
  )
  yield* step("Chromium could not open the stage.")(() => page.goto(`${input.origin}/api/v1/system/status`))
  return page
})

const journey = Effect.gen(function* (): Effect.fn.Return<
  void,
  CommandFailed | Config.ConfigError,
  Scope.Scope | HttpClient.HttpClient
> {
  const origin = yield* trialOrigin
  const password = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const page = yield* authenticatorPage({ origin })
  const host = new URL(origin).hostname

  const session = yield* signIn({ origin, email: reviewer, password, what: "The reviewer's sign-in" })
  const registration = yield* send({
    origin,
    method: "GET",
    path: "/api/auth/passkey/generate-register-options",
    status: 200,
    what: "The passkey registration options",
    cookies: session
  })
  const registering = kept({ held: session, response: registration })
  const creationOptions = yield* optionsText({ response: registration, what: "The registration options" })
  const credential = yield* created({ page, options: creationOptions })
  yield* holds({ ok: credential !== null, message: "The virtual authenticator made no passkey." })
  yield* send({
    origin,
    method: "POST",
    path: "/api/auth/passkey/verify-registration",
    status: 200,
    what: "Verifying the new passkey",
    cookies: registering,
    body: { response: credential, name: "Integration passkey" }
  })
  yield* Console.log(`Added a passkey for the reviewer on ${host} (HTTP 200).`)

  yield* send({
    origin,
    method: "POST",
    path: "/api/auth/sign-out",
    status: 200,
    what: "Signing the reviewer out",
    cookies: registering,
    body: {}
  })
  const authentication = yield* send({
    origin,
    method: "GET",
    path: "/api/auth/passkey/generate-authenticate-options",
    status: 200,
    what: "The passkey sign-in options"
  })
  const authenticating = kept({ held: Cookies.empty, response: authentication })
  const requestOptions = yield* optionsText({ response: authentication, what: "The sign-in options" })
  const assertion = yield* asserted({ page, options: requestOptions })
  yield* holds({ ok: assertion !== null, message: "The virtual authenticator signed nothing." })
  const verified = yield* send({
    origin,
    method: "POST",
    path: "/api/auth/passkey/verify-authentication",
    status: 200,
    what: "Signing in with the passkey",
    cookies: authenticating,
    body: { response: assertion }
  })
  const signedIn = kept({ held: authenticating, response: verified })
  const who = yield* send({
    origin,
    method: "GET",
    path: "/api/auth/get-session",
    status: 200,
    what: "The passkey session",
    cookies: signedIn
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: PasskeySession, what: "The passkey session" })))
  yield* holds({
    ok: who.user.id === "usr_reviewer",
    message: "The passkey signed in someone other than the reviewer."
  })
  yield* Console.log("Signed out, then signed in again with the passkey alone (HTTP 200).")

  const listed = yield* send({
    origin,
    method: "GET",
    path: "/api/auth/passkey/list-user-passkeys",
    status: 200,
    what: "The reviewer's passkeys",
    cookies: signedIn
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Passkeys, what: "The reviewer's passkeys" })))
  yield* holds({ ok: listed.length === 1, message: `The reviewer holds ${listed.length} passkeys, not 1.` })
  yield* Effect.forEach(
    listed,
    ({ id }) =>
      send({
        origin,
        method: "POST",
        path: "/api/auth/passkey/delete-passkey",
        status: 200,
        what: "Removing the passkey",
        cookies: signedIn,
        body: { id }
      }),
    { concurrency: 1 }
  )
  const left = yield* send({
    origin,
    method: "GET",
    path: "/api/auth/passkey/list-user-passkeys",
    status: 200,
    what: "The reviewer's passkeys after removal",
    cookies: signedIn
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Passkeys, what: "The passkeys left" })))
  yield* holds({ ok: A.isReadonlyArrayEmpty(left), message: "The passkey was not removed." })
  yield* Console.log("Removed the passkey; the reviewer holds none.")
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Add, use and remove a passkey on the deployed stage in Chromium with a virtual authenticator.
 *
 * @category commands
 */
export const authTrialPasskeyCommand = Command.make("trial-passkey", {}, () => Effect.scoped(journey)).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription("Check step 8's passkey rows on the integration stage in Chromium"),
  example({ does: "Adds, signs in with and removes a passkey through a virtual authenticator" })
)

/**
 * On the deployed integration stage in headless Chromium with a virtual authenticator (Chrome DevTools' WebAuthn
 * domain): enroll a passkey through the Passkeys dialog, sign in from the sign-in screen using the passkey alone,
 * refuse preview-origin WebAuthn options/ceremonies/origins, and remove the passkey through the UI.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Base64Url from "effect/encoding/Base64Url"
import * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { JSHandle, Page } from "playwright-core"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { withJsonText } from "@beep/schema/Wire"

import { CrossSiteRequest } from "@inventory/kernel/AccessError"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { step } from "../Journey/Journey.service.ts"
import { closeDialog, openMenuDialog, signInOnScreen, signOutAccountMenu } from "./TrialBrowser.task.ts"
import {
  decoded,
  failed,
  holds,
  kept,
  launchTrialChromium,
  refusalOf,
  reviewer,
  send,
  signIn,
  trialOrigin
} from "./TrialSite.task.ts"

const fallbackPreviewHostPrefix = "inventory-website-pr-999"
const secondaryPreviewHostPrefix = "inventory-website-pr-998"
const passkeyName = "Integration passkey"
const reviewerMenuButton = /^Trial reviewer\. Theme and sign out$/
const JsonRecord = S.Record(S.String, S.Unknown).pipe(
  withJsonText,
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

const hasSessionCookie = (cookies: Cookies.Cookies): boolean =>
  cookies.pipe(Cookies.toRecord, R.keys, A.some(Str.endsWith("session_token")))

/**
 * Derive a distinct preview-deployment origin from a stage origin for cross-origin and RP refusal checks.
 *
 * @category constructors
 */
export const previewOriginOf = (origin: string): string => {
  const url = new URL(origin)
  const labels = Str.split(url.hostname, ".")
  if (labels.length < 2) {
    url.hostname = `pr-999.${url.hostname}`
    return url.origin
  }
  const rest = A.drop(labels, 1)
  const replacement = labels[0] === fallbackPreviewHostPrefix ? secondaryPreviewHostPrefix : fallbackPreviewHostPrefix
  url.hostname = A.join([replacement, ...rest], ".")
  return url.origin
}

/**
 * Rewrite `response.clientDataJSON` in a WebAuthn credential JSON payload so `origin` names `previewOrigin`.
 *
 * @category constructors
 */
export const withPreviewClientDataOrigin = Effect.fn("AuthTrialPasskey.withPreviewClientDataOrigin")(function* (input: {
  readonly credential: unknown
  readonly previewOrigin: string
}): Effect.fn.Return<unknown, CommandFailed> {
  const top = yield* JsonRecord.decodeUnknownEffect(input.credential).pipe(
    Effect.mapError(() => failed("The WebAuthn credential did not decode as an object."))
  )
  const responseObj = yield* JsonRecord.decodeUnknownEffect(top["response"]).pipe(
    Effect.mapError(() => failed("The WebAuthn credential carried no response object."))
  )
  const encodedClientData = yield* S.decodeUnknownEffect(S.NonEmptyString)(responseObj["clientDataJSON"]).pipe(
    Effect.mapError(() => failed("The WebAuthn credential carried no clientDataJSON text."))
  )
  const clientDataText = yield* Base64Url.decodeString(encodedClientData).pipe(
    Effect.fromResult,
    Effect.mapError(() => failed("The WebAuthn clientDataJSON was not valid base64url text."))
  )
  const clientData = yield* JsonRecord.FromJson.decodeEffect(clientDataText).pipe(
    Effect.mapError(() => failed("The WebAuthn clientDataJSON did not decode as a JSON object."))
  )
  const updatedText = yield* JsonRecord.FromJson.encodeEffect({
    ...clientData,
    origin: input.previewOrigin
  }).pipe(Effect.mapError(() => failed("The rewritten clientDataJSON could not be encoded.")))
  return {
    ...top,
    response: {
      ...responseObj,
      clientDataJSON: Base64Url.encode(updatedText)
    }
  }
})

const withPreviewRpId = Effect.fn("AuthTrialPasskey.withPreviewRpId")(function* (input: {
  readonly optionsJson: string
  readonly previewHost: string
}): Effect.fn.Return<string, CommandFailed> {
  const parsed = yield* JsonRecord.FromJson.decodeEffect(input.optionsJson).pipe(
    Effect.mapError(() => failed("The passkey registration options did not decode as JSON."))
  )
  const rp = yield* JsonRecord.decodeUnknownEffect(parsed["rp"]).pipe(
    Effect.mapError(() => failed("The passkey registration options carried no rp object."))
  )
  return yield* JsonRecord.FromJson.encodeEffect({
    ...parsed,
    rp: { ...rp, id: input.previewHost }
  }).pipe(Effect.mapError(() => failed("The preview relying-party options could not be encoded.")))
})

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

const AuthenticateOptions = S.fromJsonString(
  S.Struct({
    rpId: S.String,
    userVerification: S.String
  })
).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))

const RegisterOptions = S.fromJsonString(
  S.Struct({
    rp: S.Struct({ id: S.String }),
    authenticatorSelection: S.Struct({ userVerification: S.String })
  })
).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))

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

/** Chromium on the hosted stage origin with a virtual authenticator that verifies its user. */
const authenticatorPage = Effect.fn("AuthTrialPasskey.authenticatorPage")(function* (input: {
  readonly origin: string
}): Effect.fn.Return<Page, CommandFailed | Config.ConfigError, Scope.Scope> {
  const browser = yield* launchTrialChromium("Chromium did not start.")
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
  yield* step("Chromium could not open the stage.")(() => page.goto(input.origin))
  return page
})

const enrollPasskeyOnScreen = Effect.fn("AuthTrialPasskey.enrollPasskeyOnScreen")(function* (input: {
  readonly page: Page
  readonly password: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed> {
  yield* signInOnScreen({ page: input.page, email: reviewer, password: input.password })
  yield* step("Signing in as Trial reviewer did not open the signed-in shell.")(() =>
    input.page.getByRole("button", { name: reviewerMenuButton }).waitFor()
  )
  const dialog = yield* openMenuDialog({
    page: input.page,
    menuButton: reviewerMenuButton,
    item: "Passkeys",
    dialog: "Passkeys"
  })
  yield* step("The Passkeys dialog did not show the empty list initially.")(() =>
    dialog.getByText("No passkeys registered.", { exact: true }).waitFor()
  )
  const nameField = dialog.getByLabel("Passkey name", { exact: true })
  yield* step("Could not fill the Passkey name field.")(() => nameField.fill(passkeyName))
  yield* step("Could not submit Add passkey.")(() =>
    dialog.getByRole("button", { name: "Add passkey", exact: true }).click()
  )
  yield* step("The added passkey did not appear in the Passkeys dialog.")(() =>
    dialog.getByText(passkeyName, { exact: true }).waitFor()
  )
  yield* step("The remove button for the added passkey did not appear.")(() =>
    dialog.getByRole("button", { name: `Remove ${passkeyName}`, exact: true }).waitFor()
  )
  yield* Console.log(
    `Screen [passkey-enroll]: opened "Passkeys", read "No passkeys registered.", typed "${passkeyName}", clicked "Add passkey", and read "${passkeyName}" with "Remove ${passkeyName}".`
  )
  yield* closeDialog({ dialog, name: "Passkeys" })
})

const signInPasskeyOnScreen = Effect.fn("AuthTrialPasskey.signInPasskeyOnScreen")(function* (input: {
  readonly page: Page
}): Effect.fn.Return<void, CommandFailed> {
  yield* signOutAccountMenu({ page: input.page, menuButton: reviewerMenuButton })
  const passkeyButton = input.page.getByRole("button", { name: "Sign in with a passkey", exact: true })
  yield* step("The Sign in with a passkey button did not appear.")(() => passkeyButton.waitFor())
  yield* step("Could not click Sign in with a passkey.")(() => passkeyButton.click())
  yield* step("Passkey sign-in did not open the signed-in shell.")(() =>
    input.page.getByRole("button", { name: reviewerMenuButton }).waitFor()
  )
  const rawSession = yield* step("Could not read the browser passkey session.")(() =>
    input.page.evaluate(
      'fetch("/api/auth/get-session", { headers: { accept: "application/json" } }).then(function(r){ if(!r.ok){ throw new Error("HTTP " + r.status); } return r.json(); })'
    )
  )
  const who = yield* S.decodeUnknownEffect(PasskeySession)(rawSession).pipe(
    Effect.mapError(() => failed("The browser passkey session returned an unexpected body."))
  )
  yield* holds({
    ok: who.user.id === "usr_reviewer",
    message: "The browser passkey signed in someone other than the reviewer."
  })
  yield* Console.log(
    'Screen [passkey-sign-in]: signed out to the sign-in screen, clicked "Sign in with a passkey", and reached the signed-in shell as "Trial reviewer" (usr_reviewer).'
  )
})

const verifyPreviewAuthRefusals = Effect.fn("AuthTrialPasskey.verifyPreviewAuthRefusals")(function* (input: {
  readonly origin: string
  readonly host: string
  readonly previewOrigin: string
  readonly page: Page
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const authentication = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/passkey/generate-authenticate-options",
    status: 200,
    what: "The passkey sign-in options"
  })
  const authenticating = kept({ held: Cookies.empty, response: authentication })
  const requestOptionsText = yield* optionsText({ response: authentication, what: "The sign-in options" })
  const parsedAuth = yield* AuthenticateOptions.decodeEffect(requestOptionsText).pipe(
    Effect.mapError(() => failed("The passkey sign-in options did not declare rpId and userVerification."))
  )
  yield* holds({
    ok: parsedAuth.rpId === input.host && parsedAuth.userVerification === "required",
    message: `Passkey authentication options used rpId=${parsedAuth.rpId} and userVerification=${parsedAuth.userVerification}.`
  })
  const assertion = yield* asserted({ page: input.page, options: requestOptionsText })
  yield* holds({ ok: assertion !== null, message: "The virtual authenticator signed nothing for preview check." })
  const previewAssertion = yield* withPreviewClientDataOrigin({
    credential: assertion,
    previewOrigin: input.previewOrigin
  })
  const crossSiteAuth = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/passkey/verify-authentication",
    status: 403,
    headers: R.singleton("origin", input.previewOrigin),
    cookies: authenticating,
    body: { response: previewAssertion },
    what: "Cross-origin passkey authentication"
  })
  yield* decoded({
    response: crossSiteAuth,
    schema: CrossSiteRequest,
    what: "Cross-origin passkey authentication"
  })
  yield* holds({
    ok: Cookies.isEmpty(crossSiteAuth.cookies),
    message: "Cross-origin passkey authentication set a cookie."
  })
  const forgedAuth = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/passkey/verify-authentication",
    status: 400,
    cookies: authenticating,
    body: { response: previewAssertion },
    what: "Preview-origin clientDataJSON passkey authentication"
  })
  const authRefusal = yield* refusalOf({
    response: forgedAuth,
    what: "Preview-origin clientDataJSON passkey authentication"
  })
  yield* holds({
    ok: authRefusal.code === "AUTHENTICATION_FAILED",
    message: `Preview-origin authentication answered ${authRefusal.code} instead of AUTHENTICATION_FAILED.`
  })
  yield* holds({
    ok: !hasSessionCookie(forgedAuth.cookies),
    message: "Preview-origin passkey authentication set a session cookie."
  })
})

const verifyPreviewRegistrationRefusals = Effect.fn("AuthTrialPasskey.verifyPreviewRegistrationRefusals")(
  function* (input: {
    readonly origin: string
    readonly host: string
    readonly previewOrigin: string
    readonly page: Page
    readonly apiSession: Cookies.Cookies
  }): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
    const previewHost = new URL(input.previewOrigin).hostname
    const registration = yield* send({
      origin: input.origin,
      method: "GET",
      path: "/api/auth/passkey/generate-register-options",
      status: 200,
      what: "The passkey registration options",
      cookies: input.apiSession
    })
    const registering = kept({ held: input.apiSession, response: registration })
    const creationOptionsText = yield* optionsText({ response: registration, what: "The registration options" })
    const parsedReg = yield* RegisterOptions.decodeEffect(creationOptionsText).pipe(
      Effect.mapError(() => failed("The passkey registration options did not declare rp.id and userVerification."))
    )
    yield* holds({
      ok: parsedReg.rp.id === input.host && parsedReg.authenticatorSelection.userVerification === "required",
      message: `Passkey registration options used rp.id=${parsedReg.rp.id} and userVerification=${parsedReg.authenticatorSelection.userVerification}.`
    })
    const previewRpJson = yield* withPreviewRpId({ optionsJson: creationOptionsText, previewHost })
    const previewRpLiteral = yield* quoted({ options: previewRpJson, what: "The preview-RP registration options" })
    const rpErrorName = yield* step("Chromium did not evaluate preview relying-party creation.")(() =>
      input.page.evaluate(
        `(function(){ return navigator.credentials.create({ publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(JSON.parse(${previewRpLiteral})) }).then(function(){ return ""; }, function(e){ return e instanceof Error ? e.name : String(e); }); })()`
      )
    )
    yield* holds({
      ok: rpErrorName === "SecurityError",
      message: `Browser preview rpId check returned ${rpErrorName} instead of SecurityError.`
    })
    const credential = yield* created({ page: input.page, options: creationOptionsText })
    yield* holds({ ok: credential !== null, message: "The virtual authenticator made no passkey for preview check." })
    const previewCredential = yield* withPreviewClientDataOrigin({
      credential,
      previewOrigin: input.previewOrigin
    })
    const crossSiteReg = yield* send({
      origin: input.origin,
      method: "POST",
      path: "/api/auth/passkey/verify-registration",
      status: 403,
      headers: R.singleton("origin", input.previewOrigin),
      cookies: registering,
      body: { response: previewCredential, name: "Preview passkey" },
      what: "Cross-origin passkey registration"
    })
    yield* decoded({
      response: crossSiteReg,
      schema: CrossSiteRequest,
      what: "Cross-origin passkey registration"
    })
    const forgedReg = yield* send({
      origin: input.origin,
      method: "POST",
      path: "/api/auth/passkey/verify-registration",
      status: 400,
      cookies: registering,
      body: { response: previewCredential, name: "Preview passkey" },
      what: "Preview-origin clientDataJSON passkey registration"
    })
    const regRefusal = yield* refusalOf({
      response: forgedReg,
      what: "Preview-origin clientDataJSON passkey registration"
    })
    yield* holds({
      ok: regRefusal.code === "FAILED_TO_VERIFY_REGISTRATION",
      message: `Preview-origin registration answered ${regRefusal.code} instead of FAILED_TO_VERIFY_REGISTRATION.`
    })
    const listed = yield* send({
      origin: input.origin,
      method: "GET",
      path: "/api/auth/passkey/list-user-passkeys",
      status: 200,
      what: "The reviewer's passkeys after preview refusals",
      cookies: input.apiSession
    }).pipe(Effect.flatMap((response) => decoded({ response, schema: Passkeys, what: "The reviewer's passkeys" })))
    yield* holds({
      ok: A.isReadonlyArrayEmpty(listed),
      message: `Preview registration left ${listed.length} passkeys instead of 0.`
    })
  }
)

const removePasskeyOnScreen = Effect.fn("AuthTrialPasskey.removePasskeyOnScreen")(function* (input: {
  readonly origin: string
  readonly page: Page
  readonly apiSession: Cookies.Cookies
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const dialog = yield* openMenuDialog({
    page: input.page,
    menuButton: reviewerMenuButton,
    item: "Passkeys",
    dialog: "Passkeys"
  })
  yield* step("The Passkeys dialog did not display the enrolled passkey before removal.")(() =>
    dialog.getByText(passkeyName, { exact: true }).waitFor()
  )
  yield* step("Could not click Remove Integration passkey.")(() =>
    dialog.getByRole("button", { name: `Remove ${passkeyName}`, exact: true }).click()
  )
  yield* step("Removing the passkey did not return the dialog to its empty message.")(() =>
    dialog.getByText("No passkeys registered.", { exact: true }).waitFor()
  )
  const left = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/passkey/list-user-passkeys",
    status: 200,
    what: "The reviewer's passkeys after screen removal",
    cookies: input.apiSession
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Passkeys, what: "The passkeys left" })))
  yield* holds({ ok: A.isReadonlyArrayEmpty(left), message: "The passkey remained registered after screen removal." })
  yield* closeDialog({ dialog, name: "Passkeys" })
  yield* Console.log(
    `Screen [passkey-remove]: opened "Passkeys", clicked "Remove ${passkeyName}", read "No passkeys registered.", and confirmed 0 passkeys remain via API.`
  )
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
  const previewOrigin = previewOriginOf(origin)

  yield* enrollPasskeyOnScreen({ page, password })
  yield* signInPasskeyOnScreen({ page })
  yield* verifyPreviewAuthRefusals({ origin, host, previewOrigin, page })

  const apiSession = yield* signIn({
    origin,
    email: reviewer,
    password,
    what: "The reviewer's API verification session"
  })
  yield* removePasskeyOnScreen({ origin, page, apiSession })
  yield* verifyPreviewRegistrationRefusals({ origin, host, previewOrigin, page, apiSession })
  yield* Console.log(
    `Refused preview origin (${previewOrigin}) on passkey authentication (403 CrossSiteRequest, 400 AUTHENTICATION_FAILED), registration (403 CrossSiteRequest, 400 FAILED_TO_VERIFY_REGISTRATION, count stayed 0), and browser preview rpId (SecurityError).`
  )
  yield* signOutAccountMenu({ page, menuButton: reviewerMenuButton })
  yield* send({
    origin,
    method: "POST",
    path: "/api/auth/sign-out",
    status: 200,
    what: "Signing out the passkey API verification session",
    cookies: apiSession,
    body: {}
  })
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Enroll, sign in with and remove a passkey on the deployed stage screens in Chromium with a virtual authenticator,
 * and verify preview-origin refusals.
 *
 * @category commands
 */
export const authTrialPasskeyCommand = Command.make("trial-passkey", {}, () => Effect.scoped(journey)).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription("Check step 8's passkey rows on the integration stage in Chromium"),
  example({ does: "Enrols, signs in with, refuses preview origins for and removes a passkey in Chromium" })
)

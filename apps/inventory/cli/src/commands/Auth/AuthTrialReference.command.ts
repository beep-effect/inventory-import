/**
 * On the deployed integration stage: both OpenAPI documents with one harmless request to each base, Better
 * Auth's refusal in Spanish and its English fallback, and the last-login-method mark after a sign-in and a failure.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { lastLoginMethodCookie } from "@beep/better-auth/ClientSchema"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { decoded, holds, kept, refusalOf, reviewer, send, signIn, trialOrigin } from "./TrialSite.task.ts"

/** An OpenAPI document, as far as this check reads it. */
class Document extends S.Opaque<Document, { readonly brand: unique symbol }>()(
  S.Struct({
    openapi: S.String.pipe(S.annotateKey({ description: "The OpenAPI version the document is written in" })),
    paths: S.Record(S.String, S.Unknown).pipe(S.annotateKey({ description: "The document's operations by path" }))
  }).pipe($I.annotate("Document", { description: "An OpenAPI document the stage serves" }))
) {}

export declare namespace Document {
  /**
   * The document as served.
   *
   * @category models
   */
  export interface Encoded {
    readonly openapi: string
    readonly paths: { readonly [path: string]: unknown }
  }
}

const unknownAccount = { email: "nobody@inventory-trial.invalid", password: "not-the-password-of-anyone" }

/** Both documents, each served, and one harmless request to each one's own base. */
const documents = Effect.fn("TrialReference.documents")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const { origin } = input
  const auth = yield* send({
    origin,
    method: "GET",
    path: "/api/auth/open-api/generate-schema",
    status: 200,
    what: "The Authentication document"
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Document, what: "The Authentication document" })))
  yield* holds({
    ok: R.has(auth.paths, "/sign-in/email"),
    message: "The Authentication document does not describe sign-in."
  })
  const inventory = yield* send({
    origin,
    method: "GET",
    path: "/api/v1/openapi.json",
    status: 200,
    what: "The Inventory API document"
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: Document, what: "The Inventory API document" })))
  yield* holds({
    ok: R.has(inventory.paths, "/api/v1/system/status"),
    message: "The Inventory API document does not describe the system status."
  })
  yield* send({ origin, method: "GET", path: "/api/auth/get-session", status: 200, what: "Authentication's session" })
  yield* send({
    origin,
    method: "GET",
    path: "/api/v1/system/status",
    status: 200,
    cookies: input.cookies,
    what: "Inventory's system status"
  })
  yield* Console.log(
    "Served both documents (Inventory API, Authentication) and answered one request on each base (HTTP 200)."
  )
})

/** The same refusal said in Spanish and, for a language the app does not ship, in English; its code unchanged. */
const refusalLanguage = Effect.fn("TrialReference.refusalLanguage")(function* (
  origin: string
): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const said = (language: string) =>
    send({
      origin,
      method: "POST",
      path: "/api/auth/sign-in/email",
      status: 401,
      challenge: true,
      headers: R.singleton("accept-language", language),
      body: unknownAccount,
      what: `A refused sign-in read in ${language}`
    }).pipe(Effect.flatMap((response) => refusalOf({ response, what: `A refused sign-in read in ${language}` })))
  const spanish = yield* said("es")
  const fallback = yield* said("zz")
  yield* holds({
    ok: spanish.code === "INVALID_EMAIL_OR_PASSWORD" && fallback.code === spanish.code,
    message: "The refusal's code changed with the language."
  })
  yield* holds({ ok: fallback.message === "Invalid email or password", message: "The fallback is not English." })
  yield* holds({ ok: spanish.message !== fallback.message, message: "The Spanish refusal reads in English." })
  yield* Console.log(`The refusal reads "${spanish.message}" in Spanish and falls back to English; its code is kept.`)
})

/** The method used last is marked after a sign-in, and a failed sign-in leaves the mark. */
const lastLoginMethod = Effect.fn("TrialReference.lastLoginMethod")(function* (input: {
  readonly origin: string
  readonly password: Redacted.Redacted<string>
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const { origin } = input
  const cookies = yield* signIn({ origin, email: reviewer, password: input.password, what: "The reviewer's sign-in" })
  const marked = Cookies.getValue(cookies, lastLoginMethodCookie)
  yield* holds({ ok: O.contains(marked, "email"), message: "A password sign-in did not mark the method used." })
  const failed = yield* send({
    origin,
    method: "POST",
    path: "/api/auth/sign-in/email",
    status: 401,
    challenge: true,
    cookies,
    // Any password but the reviewer's: the sign-in must fail.
    body: { email: reviewer, password: "not-the-reviewer-password-0" },
    what: "A failed sign-in"
  })
  const after = kept({ held: cookies, response: failed })
  yield* holds({
    ok: after.pipe(Cookies.getValue(lastLoginMethodCookie), O.contains("email")),
    message: "A failed sign-in changed the method marked last."
  })
  yield* Console.log(`${lastLoginMethodCookie} reads email after the sign-in and still after a failed one.`)
  return cookies
})

const verify = Effect.gen(function* () {
  const origin = yield* trialOrigin
  const password = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const cookies = yield* lastLoginMethod({ origin, password })
  yield* documents({ origin, cookies })
  yield* refusalLanguage(origin)
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Read both OpenAPI documents, a refusal in two languages and the last-login-method mark on the deployed stage.
 *
 * @category commands
 */
export const authTrialReferenceCommand = Command.make("trial-reference", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription("Check step 2's OpenAPI, i18n and last-login-method rows on the integration stage"),
  example({ does: "Reads both documents, a refusal in Spanish and English, and the last login mark" })
)

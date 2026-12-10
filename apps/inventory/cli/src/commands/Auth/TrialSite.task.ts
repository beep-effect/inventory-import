/**
 * Requests against the integration stage's pinned site: its origin from the run's settings, the always-pass challenge
 * its test keys accept, and the cookies a signed-in seeded account carries from one request to the next.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { UnknownValue } from "@beep/schema/Wire"

import { IntegrationHost } from "@inventory/access-host/IntegrationStage"

import { $I } from "../../../../src/internal/identity.ts"
import { CommandFailed } from "../../Cli.errors.ts"

/**
 * A failure in the command's own words.
 *
 * @category constructors
 */
export const failed = (message: string) => CommandFailed.make({ message })

/**
 * Succeed when the observation holds, otherwise stop with what was expected.
 *
 * @category programs
 */
export const holds = (input: { readonly ok: boolean; readonly message: string }) =>
  input.ok ? Effect.void : Effect.fail(failed(input.message))

/**
 * Any response passes the challenge under Cloudflare's always-pass test secret; this is the one the test site key's
 * widget itself hands out.
 *
 * @category constants
 */
export const passedChallenge = "XXXX.DUMMY.TOKEN.XXXX"

/**
 * The seeded reviewer: an admin of Prairie and Northline, and the stage's one named operator.
 *
 * @category constants
 */
export const reviewer = "reviewer@inventory-trial.invalid"

/**
 * The pinned site's origin, read from the run's settings and refused unless it is the integration stage's.
 *
 * @category programs
 */
export const trialOrigin = Config.schema(IntegrationHost, "AUTH_INTEGRATION_TURNSTILE_HOST").pipe(
  Config.map((host) => `https://${host}`)
)

/** The site asked the run to wait before its next request. */
class RateLimited extends S.TaggedError<RateLimited, { readonly brand: unique symbol }>($I.id("RateLimited"))(
  "RateLimited",
  { wait: S.Duration.pipe(S.annotateKey({ description: "How long the site asked the run to wait" })) },
  { description: "The integration stage answered 429." }
) {}

const waitSeconds = S.decodeUnknownOption(S.FiniteFromString.check(S.isBetween({ minimum: 1, maximum: 120 })))

/** The response's `retry-after` in seconds, or a minute, the limits' window. */
const retryAfter = (response: HttpClientResponse.HttpClientResponse): Duration.Duration =>
  waitSeconds(response.headers["retry-after"]).pipe(
    O.map((seconds) => Duration.seconds(seconds + 1)),
    O.getOrElse(() => Duration.minutes(1))
  )

/** One request to the site, and the status it must answer with. */
type Call = {
  readonly origin: string
  readonly method: "GET" | "POST"
  readonly path: string
  readonly status: number
  readonly what: string
  readonly body?: unknown
  readonly cookies?: Cookies.Cookies
  readonly headers?: Readonly<Record<string, string>>
  /** Carry the always-pass challenge. */
  readonly challenge?: boolean
}

/**
 * Send one request to the site from its own origin, with the cookies given, and require the status named.
 *
 * @category programs
 */
export const send = Effect.fn("TrialSite.send")(function* (
  input: Call
): Effect.fn.Return<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient> {
  const refused = () => failed(`${input.what} did not return HTTP ${input.status}.`)
  const cookie = Cookies.toCookieHeader(input.cookies ?? Cookies.empty)
  const { origin } = input
  const headers = {
    origin,
    accept: "application/json",
    ...(input.challenge === true ? { "x-captcha-response": passedChallenge } : {}),
    ...(Str.isEmpty(cookie) ? {} : { cookie }),
    ...input.headers
  }
  const request = HttpClientRequest.make(input.method)(`${origin}${input.path}`, { headers })
  const text = yield* O.fromUndefinedOr(input.body).pipe(
    O.map(UnknownValue.FromJson.encodeEffect),
    Effect.transposeOption,
    Effect.mapError(refused)
  )
  const sent = O.match(text, {
    onNone: () => request,
    onSome: (body) => HttpClientRequest.bodyText(request, body, "application/json")
  })
  // The stage counts sign-ins and its coarse limit by the runner's address: a 429 is waited out, never a result.
  const limited = HttpClient.execute(sent).pipe(
    Effect.timeout("30 seconds"),
    Effect.mapError(refused),
    Effect.filterOrFail(
      (response) => response.status !== 429,
      (response) => RateLimited.make({ wait: retryAfter(response) })
    )
  )
  const answered = yield* limited.pipe(
    Effect.catchTag("RateLimited", ({ wait }) => wait.pipe(Effect.sleep, Effect.andThen(limited))),
    Effect.catchTag("RateLimited", ({ wait }) => wait.pipe(Effect.sleep, Effect.andThen(limited))),
    Effect.catchTag("RateLimited", () => Effect.fail(failed(`${input.what} stayed rate limited.`)))
  )
  return yield* HttpClientResponse.filterStatus(answered, (status) => status === input.status).pipe(
    Effect.mapError(refused)
  )
})

/**
 * The response's body read as `schema`, or a failure naming what returned it.
 *
 * @category programs
 */
export const decoded = <A, I>(input: {
  readonly response: HttpClientResponse.HttpClientResponse
  readonly schema: S.Codec<A, I>
  readonly what: string
}) =>
  HttpClientResponse.schemaBodyJson(input.schema)(input.response).pipe(
    Effect.mapError(() => failed(`${input.what} returned an unexpected body.`))
  )

/**
 * The cookies a response set, over the ones already held.
 *
 * @category programs
 */
export const kept = (input: {
  readonly held: Cookies.Cookies
  readonly response: HttpClientResponse.HttpClientResponse
}): Cookies.Cookies => Cookies.merge(input.held, input.response.cookies)

/**
 * Better Auth's refusal: its code and the words it said.
 *
 * @category models
 */
export class Refusal extends S.Opaque<Refusal, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.String.pipe(S.annotateKey({ description: "Better Auth's refusal code" })),
    message: S.String.pipe(S.annotateKey({ description: "The words the refusal was said in" }))
  }).pipe($I.annotate("Refusal", { description: "A refusal Better Auth answered with" }))
) {}

export declare namespace Refusal {
  /**
   * The refusal as Better Auth writes it.
   *
   * @category models
   */
  export interface Encoded {
    readonly code: string
    readonly message: string
  }
}

/**
 * The refusal a response carried.
 *
 * @category programs
 */
export const refusalOf = (input: { readonly response: HttpClientResponse.HttpClientResponse; readonly what: string }) =>
  decoded({ ...input, schema: Refusal })

/**
 * Sign a seeded account in by password through the challenge, and keep its session cookies.
 *
 * @category programs
 */
export const signIn = Effect.fn("TrialSite.signIn")(function* (input: {
  readonly origin: string
  readonly email: string
  readonly password: Redacted.Redacted<string>
  readonly what: string
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/sign-in/email",
    status: 200,
    what: input.what,
    challenge: true,
    body: { email: input.email, password: Redacted.value(input.password) }
  })
  const cookies = kept({ held: Cookies.empty, response })
  yield* holds({
    ok: cookies.pipe(Cookies.toRecord, R.keys, A.some(Str.endsWith("session_token"))),
    message: `${input.what} set no session cookie.`
  })
  return cookies
})

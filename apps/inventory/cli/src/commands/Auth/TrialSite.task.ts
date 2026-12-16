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
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Cookies from "effect/http/Cookies"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import type { Browser } from "playwright-core"
import { chromium } from "playwright-core"

import { UnknownValue } from "@beep/schema/Wire"

import { IntegrationHost } from "@inventory/access-host/IntegrationStage"

import { $I } from "../../../../src/internal/identity.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { step } from "../Journey/Journey.service.ts"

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
 * The seeded operator, named by the stage's AUTH_INTEGRATION_OPERATOR_EMAILS.
 *
 * @category constants
 */
export const operator = "operator@inventory-trial.invalid"

/**
 * The second seeded operator, named by the stage's AUTH_INTEGRATION_OPERATOR_EMAILS.
 *
 * @category constants
 */
export const operatorTwo = "operator-two@inventory-trial.invalid"

/**
 * The Northline-only seeded member on the integration stage.
 *
 * @category constants
 */
export const northlineOnly = "northline-member@inventory-trial.invalid"

/**
 * The email domain registered by the synthetic SSO trial providers on the integration stage.
 *
 * @category constants
 */
export const ssoDomain = "prairie-sso.invalid"

/**
 * The seeded SSO dual member belonging to both Prairie and Northline on the integration stage.
 *
 * @category constants
 */
export const ssoMember = `sso-member@${ssoDomain}`

/**
 * The seeded SSO member belonging only to Northline on the integration stage.
 *
 * @category constants
 */
export const ssoNorthline = `northline-sso@${ssoDomain}`

/**
 * An unlisted address on the synthetic SSO domain that must never be admitted or created.
 *
 * @category constants
 */
export const ssoUnlisted = `unlisted@${ssoDomain}`

/**
 * Prairie's identifier on the deployed integration stage.
 *
 * @category constants
 */
export const prairieId = "org_prairie"

/**
 * Northline's identifier on the deployed integration stage.
 *
 * @category constants
 */
export const northlineId = "org_northline"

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

/**
 * Read the retry wait duration from rate-limit response headers, or fall back to one minute.
 *
 * @category constructors
 */
export const retryAfterDelay = (headers: R.ReadonlyRecord<string, string | undefined>): Duration.Duration =>
  O.orElse(waitSeconds(headers["retry-after"]), () => waitSeconds(headers["x-retry-after"])).pipe(
    O.map((seconds) => Duration.seconds(seconds + 1)),
    O.getOrElse(() => Duration.minutes(1))
  )

/** The response's `retry-after` or `x-retry-after` in seconds, or a minute, the limits' window. */
const retryAfter = (response: HttpClientResponse.HttpClientResponse): Duration.Duration =>
  retryAfterDelay(response.headers)

/**
 * Launch headless Chromium from `CHROME_PATH` for live integration stage checks, closing it on scope release.
 *
 * @category programs
 */
export const launchTrialChromium = Effect.fn("TrialSite.launchTrialChromium")(function* (
  refusal: string
): Effect.fn.Return<Browser, CommandFailed | Config.ConfigError, Scope.Scope> {
  const executablePath = yield* Config.String("CHROME_PATH")
  return yield* Effect.acquireRelease(
    step(refusal)(() => chromium.launch({ executablePath, args: ["--no-sandbox"] })),
    (opened) => Effect.promise(() => opened.close())
  )
})

/** One request to the site, and the status it must answer with. */
type Call = {
  readonly origin: string
  readonly method: "GET" | "POST" | "PUT" | "DELETE"
  readonly path: string
  readonly status: number
  readonly what: string
  readonly body?: unknown
  readonly form?: R.ReadonlyRecord<string, string>
  readonly cookies?: Cookies.Cookies
  readonly headers?: R.ReadonlyRecord<string, string>
  /** Carry the always-pass challenge. */
  readonly challenge?: boolean
}

/**
 * Execute one request against the stage, retrying 429 rate-limit responses and returning the raw HTTP response.
 *
 * @category programs
 */
export const exchange = Effect.fn("TrialSite.exchange")(function* (
  input: Omit<Call, "status">
): Effect.fn.Return<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient> {
  const refused = () => failed(`${input.what} could not be completed.`)
  const cookieHeader = O.fromUndefinedOr(input.cookies).pipe(
    O.map(Cookies.toCookieHeader),
    O.filter(Str.isNonEmpty),
    O.match({
      onNone: () => ({}),
      onSome: (cookie) => ({ cookie })
    })
  )
  const { origin } = input
  const headers = {
    origin,
    accept: "application/json",
    ...(input.challenge === true ? { "x-captcha-response": passedChallenge } : {}),
    ...cookieHeader,
    ...input.headers
  }
  const request = HttpClientRequest.make(input.method)(`${origin}${input.path}`, { headers })
  const text = yield* O.fromUndefinedOr(input.body).pipe(
    O.map(UnknownValue.FromJson.encodeEffect),
    Effect.transposeOption,
    Effect.mapError(refused)
  )
  const sent = O.fromUndefinedOr(input.form).pipe(
    O.match({
      onSome: (form) => HttpClientRequest.bodyUrlParams(request, form),
      onNone: () =>
        text.pipe(
          O.match({
            onNone: () => request,
            onSome: (body) => HttpClientRequest.bodyText(request, body, "application/json")
          })
        )
    })
  )
  // The stage counts sign-ins and its coarse limit by the runner's address: a 429 is waited out, never a result.
  const limited = HttpClient.execute(sent).pipe(
    Effect.timeout("30 seconds"),
    Effect.mapError(refused),
    Effect.filterOrFail(
      (response) => response.status !== 429,
      (response) => RateLimited.make({ wait: retryAfter(response) })
    )
  )
  return yield* limited.pipe(
    Effect.catchTag("RateLimited", ({ wait }) => wait.pipe(Effect.sleep, Effect.andThen(limited))),
    Effect.catchTag("RateLimited", ({ wait }) => wait.pipe(Effect.sleep, Effect.andThen(limited))),
    Effect.catchTag("RateLimited", () => Effect.fail(failed(`${input.what} stayed rate limited.`)))
  )
})

/**
 * Send one request to the site from its own origin, with the cookies given, and require the status named.
 *
 * @category programs
 */
export const send = Effect.fn("TrialSite.send")(function* (
  input: Call
): Effect.fn.Return<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient> {
  const answered = yield* exchange(input)
  return yield* HttpClientResponse.filterStatus(answered, (status) => status === input.status).pipe(
    Effect.mapError(() => failed(`${input.what} did not return HTTP ${input.status} (got HTTP ${answered.status}).`))
  )
})

/**
 * The response's body read as `schema`, or a failure naming what returned it.
 *
 * @category programs
 */
export const decoded = <Sc extends S.Constraint & { readonly DecodingServices: never }>(input: {
  readonly response: HttpClientResponse.HttpClientResponse
  readonly schema: Sc
  readonly what: string
}): Effect.Effect<Sc["Type"], CommandFailed> =>
  HttpClientResponse.schemaBodyJson(input.schema)(input.response).pipe(
    Effect.mapError(() => failed(`${input.what} returned an unexpected body.`))
  )

/**
 * The cookies a response leaves active over the ones already held, dropping cookies whose value was cleared.
 *
 * @category programs
 */
export const kept = (input: {
  readonly held: Cookies.Cookies
  readonly response: HttpClientResponse.HttpClientResponse
}): Cookies.Cookies =>
  Cookies.merge(input.held, input.response.cookies).pipe(
    Cookies.toRecord,
    R.toEntries,
    A.filter(([, value]) => Str.isNonEmpty(value)),
    (active) => Cookies.setAllUnsafe(Cookies.empty, active)
  )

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
 * The non-empty `Location` redirect target carried by an HTTP response, when present.
 *
 * @category getters
 */
export const locationOf = (response: HttpClientResponse.HttpClientResponse): O.Option<string> =>
  Headers.get(response.headers, "location").pipe(O.filter(Str.isNonEmpty))

/**
 * Whether `cookies` holds an active Better Auth session token cookie.
 *
 * @category predicates
 */
export const hasSessionCookie = (cookies: Cookies.Cookies): boolean =>
  cookies.pipe(
    Cookies.toRecord,
    R.some((_, name) => Str.endsWith("session_token")(name))
  )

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
  return yield* signInWithPassword({ ...input, challenge: true })
})

/** Send a password sign-in with the caller's headers and challenge policy. @category programs */
export const signInWithPassword = Effect.fnUntraced(function* (
  input: Pick<Call, "origin" | "headers" | "challenge" | "what"> & {
    readonly email: string
    readonly password: Redacted.Redacted<string>
  }
): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    headers: { ...input.headers },
    challenge: input.challenge === true,
    method: "POST",
    path: "/api/auth/sign-in/email",
    status: 200,
    what: input.what,
    body: { email: input.email, password: Redacted.value(input.password) }
  })
  const cookies = kept({ held: Cookies.empty, response })
  yield* holds({
    ok: hasSessionCookie(cookies),
    message: `${input.what} set no session cookie.`
  })
  return cookies
})

/**
 * Select an active organization for the held session cookies.
 *
 * @category programs
 */
export const selectOrganization = Effect.fn("TrialSite.selectOrganization")(function* (
  input: Pick<Call, "origin" | "headers" | "what"> & {
    readonly cookies: Cookies.Cookies
    readonly organizationId: string
  }
): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    headers: { ...input.headers },
    method: "POST",
    path: "/api/auth/organization/set-active",
    status: 200,
    cookies: input.cookies,
    body: { organizationId: input.organizationId },
    what: input.what
  })
  return kept({ held: input.cookies, response })
})

/**
 * Sign in as the named operator and open an impersonated session for `userId`.
 */
const impersonate = Effect.fn("TrialSite.impersonate")(function* (input: {
  readonly origin: string
  readonly operatorPassword: Redacted.Redacted<string>
  readonly userId: string
  readonly what: string
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const operatorCookies = yield* signIn({
    origin: input.origin,
    email: operator,
    password: input.operatorPassword,
    what: "The operator's sign-in"
  })
  const impersonated = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/admin/impersonate-user",
    status: 200,
    cookies: operatorCookies,
    body: { userId: input.userId },
    what: input.what
  })
  return kept({ held: operatorCookies, response: impersonated })
})

/**
 * End the active impersonated session.
 *
 * @category programs
 */
export const stopImpersonating = Effect.fn("TrialSite.stopImpersonating")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly what: string
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/admin/stop-impersonating",
    status: 200,
    cookies: input.cookies,
    body: {},
    what: input.what
  })
  return kept({ held: input.cookies, response })
})

/**
 * Read the integration stage origin and the reviewer and operator passwords from the environment.
 *
 * @category programs
 */
export const trialCredentials: Effect.Effect<
  {
    readonly origin: string
    readonly reviewerPassword: Redacted.Redacted<string>
    readonly operatorPassword: Redacted.Redacted<string>
  },
  CommandFailed | Config.ConfigError
> = Effect.gen(function* () {
  const origin = yield* trialOrigin
  const reviewerPassword = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const operatorPassword = yield* Config.Redacted("AUTH_INTEGRATION_OPERATOR_PASSWORD")
  return { origin, reviewerPassword, operatorPassword }
})

/**
 * Sign in as the Prairie reviewer and open Prairie as the active organization.
 *
 * @category programs
 */
export const signInReviewerPrairie = Effect.fn("TrialSite.signInReviewerPrairie")(function* (input: {
  readonly origin: string
  readonly password: Redacted.Redacted<string>
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const signedIn = yield* signIn({
    origin: input.origin,
    email: reviewer,
    password: input.password,
    what: "The reviewer's sign-in"
  })
  return yield* selectOrganization({
    origin: input.origin,
    cookies: signedIn,
    organizationId: prairieId,
    what: "Selecting Prairie as reviewer"
  })
})

/**
 * Impersonate `userId` via the named operator and select `organizationId` on that session.
 *
 * @category programs
 */
export const impersonateInOrganization = Effect.fn("TrialSite.impersonateInOrganization")(function* (input: {
  readonly origin: string
  readonly operatorPassword: Redacted.Redacted<string>
  readonly userId: string
  readonly organizationId: string
  readonly what: string
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const impersonated = yield* impersonate({
    origin: input.origin,
    operatorPassword: input.operatorPassword,
    userId: input.userId,
    what: `Opening ${input.what}`
  })
  return yield* selectOrganization({
    origin: input.origin,
    cookies: impersonated,
    organizationId: input.organizationId,
    what: `Selecting ${input.organizationId} for ${input.what}`
  })
})

/**
 * Impersonate Dana on Northline, verify a `POST` request is refused with HTTP 403, and end impersonation.
 *
 * @category programs
 */
export const postRefusedAsDanaOnNorthline = Effect.fn("TrialSite.postRefusedAsDanaOnNorthline")(function* (input: {
  readonly origin: string
  readonly operatorPassword: Redacted.Redacted<string>
  readonly path: string
  readonly body: unknown
  readonly what: string
}): Effect.fn.Return<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient> {
  const cookies = yield* impersonateInOrganization({
    origin: input.origin,
    operatorPassword: input.operatorPassword,
    userId: "usr_dana",
    organizationId: northlineId,
    what: "Dana's impersonated session"
  })
  const refused = yield* send({
    origin: input.origin,
    method: "POST",
    path: input.path,
    status: 403,
    cookies,
    body: input.body,
    what: input.what
  })
  yield* stopImpersonating({
    origin: input.origin,
    cookies,
    what: "Stopping Dana's impersonation"
  })
  return refused
})

const resendTestDomain = "resend.dev"

/**
 * Derive a Resend labeled test-sink address (`<local>+<label>@resend.dev`) from the stage's base `@resend.dev`
 * mailbox, or `None` when the configured mailbox is not a plain `@resend.dev` test address.
 *
 * @category constructors
 */
export const labeledTrialMailbox = ({
  mailbox,
  label
}: {
  readonly mailbox: string
  readonly label: string
}): O.Option<string> => {
  const lower = Str.toLowerCase(mailbox)
  const parts = Str.split(lower, "@")
  const local = parts[0]
  const domain = parts[1]
  if (parts.length !== 2 || local === undefined || domain !== resendTestDomain || Str.isEmpty(local)) {
    return O.none()
  }
  if (Str.includes("+")(local)) return O.none()
  return O.some(`${local}+${label}@${resendTestDomain}`)
}

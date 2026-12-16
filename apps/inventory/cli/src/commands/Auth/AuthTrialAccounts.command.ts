/**
 * On the deployed integration stage, exercise account and recovery flows over HTTP: one-time browser handoff,
 * username claim/rename/isolation, shared-browser multi-session, and two-factor enrollment, trust revocation,
 * backup-code single use and second-operator recovery.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { CrossSiteRequest } from "@inventory/kernel/AccessError"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { verifyAuthenticatorScreens } from "./TrialAuthenticatorScreen.task.ts"
import {
  decoded,
  exchange,
  failed,
  holds,
  kept,
  northlineId,
  northlineOnly,
  operator,
  operatorTwo,
  prairieId,
  refusalOf,
  selectOrganization,
  send,
  signIn,
  signInReviewerPrairie,
  trialCredentials
} from "./TrialSite.task.ts"

const NullBody = S.Null.pipe($I.annotate("NullBody", { description: "A null JSON body returned when signed out" }))

class TokenReply extends S.Opaque<TokenReply, { readonly brand: unique symbol }>()(
  S.Struct({
    token: S.RedactedFromValue(S.NonEmptyString).pipe(S.annotateKey({ description: "The issued handoff code" }))
  }).pipe($I.annotate("TokenReply", { description: "A response holding a handoff code" }))
) {}

class StatusReply extends S.Opaque<StatusReply, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Boolean.pipe(S.annotateKey({ description: "Whether the operation succeeded" }))
  }).pipe($I.annotate("StatusReply", { description: "A status confirmation payload" }))
) {}

class SessionInfo extends S.Opaque<SessionInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    user: S.Struct({
      id: S.String.pipe(S.annotateKey({ description: "The signed-in user identifier" }))
    }).pipe(S.annotateKey({ description: "The signed-in user" }))
  }).pipe($I.annotate("SessionInfo", { description: "An active Better Auth session" }))
) {}

class IdentitySession extends S.Opaque<IdentitySession, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Literal("Ready").pipe(S.annotateKey({ description: "The settled identity status" })),
    actor: S.Struct({
      organizationId: S.String.pipe(S.annotateKey({ description: "The actor's active organization identifier" }))
    }).pipe(S.annotateKey({ description: "The active actor" }))
  }).pipe($I.annotate("IdentitySession", { description: "A ready Inventory identity session answer" }))
) {}

class CurrentUsernameReply extends S.Opaque<CurrentUsernameReply, { readonly brand: unique symbol }>()(
  S.Struct({
    username: S.NullOr(S.String).pipe(S.annotateKey({ description: "The claimed username or null" }))
  }).pipe($I.annotate("CurrentUsernameReply", { description: "The current claimed username response" }))
) {}

class BrowserAccountEntry extends S.Opaque<BrowserAccountEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "The account user identifier" })),
    name: S.String.pipe(S.annotateKey({ description: "The account display name" })),
    email: S.RedactedFromValue(S.String).pipe(S.annotateKey({ description: "The account email address" }))
  }).pipe($I.annotate("BrowserAccountEntry", { description: "One account remembered on a shared browser" }))
) {}

class BrowserAccountsList extends S.Opaque<BrowserAccountsList, { readonly brand: unique symbol }>()(
  S.Struct({
    current: S.String.pipe(S.annotateKey({ description: "The active account identifier" })),
    accounts: S.Array(BrowserAccountEntry).pipe(S.annotateKey({ description: "Remembered accounts on the browser" }))
  }).pipe($I.annotate("BrowserAccountsList", { description: "The browser accounts listing response" }))
) {}

class RemainingAccountsReply extends S.Opaque<RemainingAccountsReply, { readonly brand: unique symbol }>()(
  S.Struct({
    accounts: S.Array(BrowserAccountEntry).pipe(
      S.annotateKey({ description: "Remaining signed-in accounts on the browser" })
    )
  }).pipe($I.annotate("RemainingAccountsReply", { description: "Remaining accounts after an active session ended" }))
) {}

class TwoFactorEnableReply extends S.Opaque<TwoFactorEnableReply, { readonly brand: unique symbol }>()(
  S.Struct({
    totpURI: S.NonEmptyString.pipe(S.annotateKey({ description: "The authenticator enrollment otpauth URI" })),
    backupCodes: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "The single-use recovery backup codes" }))
  }).pipe($I.annotate("TwoFactorEnableReply", { description: "Enrollment secrets from /two-factor/enable" }))
) {}

class TwoFactorChallengeReply extends S.Opaque<TwoFactorChallengeReply, { readonly brand: unique symbol }>()(
  S.Struct({
    twoFactorRedirect: S.Literal(true).pipe(
      S.annotateKey({ description: "Indicates a second-factor challenge is pending" })
    )
  }).pipe(
    $I.annotate("TwoFactorChallengeReply", { description: "Sign-in response requiring second-factor verification" })
  )
) {}

class AuthenticatorSettingsReply extends S.Opaque<AuthenticatorSettingsReply, { readonly brand: unique symbol }>()(
  S.Struct({
    enabled: S.Boolean.pipe(S.annotateKey({ description: "Whether an authenticator is currently active" })),
    hasPassword: S.Boolean.pipe(S.annotateKey({ description: "Whether a credential password is set" }))
  }).pipe($I.annotate("AuthenticatorSettingsReply", { description: "Authenticator settings response" }))
) {}

class RecoveryReviewReply extends S.Opaque<RecoveryReviewReply, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(S.annotateKey({ description: "Reviewed account identifier" })),
    factorId: S.NonEmptyString.pipe(S.annotateKey({ description: "Enrolled two-factor row identifier" }))
  }).pipe($I.annotate("RecoveryReviewReply", { description: "Operator account review answer" }))
) {}

class RecoveryActivityEntry extends S.Opaque<RecoveryActivityEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    actorId: S.String.pipe(S.annotateKey({ description: "Operator identifier that performed the reset" })),
    actorName: S.String.pipe(S.annotateKey({ description: "Operator display name" })),
    createdAt: S.String.pipe(S.annotateKey({ description: "Timestamp of the recovery event" }))
  }).pipe($I.annotate("RecoveryActivityEntry", { description: "One private account recovery record" }))
) {}

class RecoveryActivityReply extends S.Opaque<RecoveryActivityReply, { readonly brand: unique symbol }>()(
  S.Struct({
    canReview: S.Boolean.pipe(S.annotateKey({ description: "Whether the caller may review target accounts" })),
    entries: S.Array(RecoveryActivityEntry).pipe(S.annotateKey({ description: "Recorded account recoveries" }))
  }).pipe($I.annotate("RecoveryActivityReply", { description: "Private recovery activity response" }))
) {}

const base32Values: R.ReadonlyRecord<string, number> = {
  A: 0,
  B: 1,
  C: 2,
  D: 3,
  E: 4,
  F: 5,
  G: 6,
  H: 7,
  I: 8,
  J: 9,
  K: 10,
  L: 11,
  M: 12,
  N: 13,
  O: 14,
  P: 15,
  Q: 16,
  R: 17,
  S: 18,
  T: 19,
  U: 20,
  V: 21,
  W: 22,
  X: 23,
  Y: 24,
  Z: 25,
  a: 0,
  b: 1,
  c: 2,
  d: 3,
  e: 4,
  f: 5,
  g: 6,
  h: 7,
  i: 8,
  j: 9,
  k: 10,
  l: 11,
  m: 12,
  n: 13,
  o: 14,
  p: 15,
  q: 16,
  r: 17,
  s: 18,
  t: 19,
  u: 20,
  v: 21,
  w: 22,
  x: 23,
  y: 24,
  z: 25,
  "2": 26,
  "3": 27,
  "4": 28,
  "5": 29,
  "6": 30,
  "7": 31
}

/** Decode an RFC 4648 Base32 secret string into raw key bytes. */
const decodeBase32 = Effect.fn("TrialAccounts.decodeBase32")(function* (
  encoded: string
): Effect.fn.Return<Uint8Array<ArrayBuffer>, CommandFailed> {
  const cleaned = Str.replace(/[\s=]+/g, "")(encoded)
  let bits = 0
  let value = 0
  const bytes: Array<number> = []
  for (const ch of cleaned) {
    const nibble = base32Values[ch]
    if (P.isUndefined(nibble)) return yield* failed("The TOTP secret contains an invalid Base32 character.")
    value = (value << 5) | nibble
    bits += 5
    if (bits >= 8) {
      bits -= 8
      bytes.push((value >>> bits) & 0xff)
    }
  }
  if (A.isArrayEmpty(bytes)) return yield* failed("The TOTP secret is empty.")
  return new Uint8Array(bytes)
})

/**
 * Compute a 6-digit RFC 6238 HMAC-SHA1 TOTP code from an `otpauth://` URI at the given epoch milliseconds.
 *
 * @category constructors
 */
export const totpFromUri = Effect.fn("TrialAccounts.totpFromUri")(function* (input: {
  readonly uri: string
  readonly atMillis: number
}): Effect.fn.Return<string, CommandFailed> {
  const parsed = yield* S.decodeEffect(S.URLFromString)(input.uri).pipe(
    Effect.mapError(() => failed("The authenticator enrollment URI is malformed."))
  )
  const secretParam = O.fromNullOr(parsed.searchParams.get("secret"))
  const secretBytes = yield* O.match(secretParam, {
    onNone: () => Effect.fail(failed("The authenticator enrollment URI carried no secret.")),
    onSome: decodeBase32
  })
  const step = Math.floor(input.atMillis / 30_000)
  const counter = new ArrayBuffer(8)
  const view = new DataView(counter)
  view.setUint32(0, Math.floor(step / 0x1_0000_0000), false)
  view.setUint32(4, step >>> 0, false)
  const cryptoKey = yield* Effect.tryPromise({
    try: () => crypto.subtle.importKey("raw", secretBytes, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]),
    catch: () => failed("Could not prepare HMAC key for TOTP code generation.")
  })
  const mac = yield* Effect.tryPromise({
    try: () => crypto.subtle.sign("HMAC", cryptoKey, counter),
    catch: () => failed("Could not sign TOTP counter.")
  })
  const digest = new Uint8Array(mac)
  const tail = digest[digest.length - 1]
  if (!P.isNumber(tail)) return yield* failed("Unexpected HMAC digest length.")
  const offset = tail & 0x0f
  const b0 = digest[offset]
  const b1 = digest[offset + 1]
  const b2 = digest[offset + 2]
  const b3 = digest[offset + 3]
  if (!P.isNumber(b0) || !P.isNumber(b1) || !P.isNumber(b2) || !P.isNumber(b3)) {
    return yield* failed("Unexpected HMAC digest length.")
  }
  const binary = ((b0 & 0x7f) << 24) | ((b1 & 0xff) << 16) | ((b2 & 0xff) << 8) | (b3 & 0xff)
  const otp = String(binary % 1_000_000)
  return Str.padStart(otp, 6, "0")
})

const totpNow = (uri: string): Effect.Effect<string, CommandFailed> =>
  DateTime.now.pipe(Effect.flatMap((now) => totpFromUri({ uri, atMillis: DateTime.toEpochMillis(now) })))

/** Sign in by email and password inside an existing cookie jar, updating its cookies. */
const signInEmailInto = Effect.fn("TrialAccounts.signInEmailInto")(function* (input: {
  readonly origin: string
  readonly jar: Cookies.Cookies
  readonly email: string
  readonly password: Redacted.Redacted<string>
  readonly what: string
}): Effect.fn.Return<
  { readonly cookies: Cookies.Cookies; readonly response: HttpClientResponse.HttpClientResponse },
  CommandFailed,
  HttpClient.HttpClient
> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/sign-in/email",
    status: 200,
    cookies: input.jar,
    challenge: true,
    body: { email: input.email, password: Redacted.value(input.password) },
    what: input.what
  })
  return { cookies: kept({ held: input.jar, response }), response }
})

/** Sign out the active browser cookies and strip cleared cookies. */
const signOutJar = Effect.fn("TrialAccounts.signOutJar")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly what: string
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/sign-out",
    status: 200,
    cookies: input.cookies,
    body: {},
    what: input.what
  })
  return kept({ held: input.cookies, response })
})

/** Require `get-session` to return an active session belonging to `expectedUserId`. */
const assertSessionUser = Effect.fn("TrialAccounts.assertSessionUser")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly expectedUserId: string
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/get-session",
    status: 200,
    cookies: input.cookies,
    what: input.what
  })
  const session = yield* decoded({ response, schema: SessionInfo, what: input.what })
  yield* holds({
    ok: session.user.id === input.expectedUserId,
    message: `${input.what} opened ${session.user.id} instead of ${input.expectedUserId}.`
  })
})

/** Require `get-session` to return JSON `null`. */
const assertSignedOut = Effect.fn("TrialAccounts.assertSignedOut")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/get-session",
    status: 200,
    cookies: input.cookies,
    what: input.what
  })
  yield* decoded({ response, schema: NullBody, what: input.what })
})

/** Require `/api/v1/identity/session` to be Ready in `expectedOrganizationId`. */
const assertIdentityOrganization = Effect.fn("TrialAccounts.assertIdentityOrganization")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly expectedOrganizationId: string
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/identity/session",
    status: 200,
    cookies: input.cookies,
    what: input.what
  })
  const identity = yield* decoded({ response, schema: IdentitySession, what: input.what })
  yield* holds({
    ok: identity.actor.organizationId === input.expectedOrganizationId,
    message: `${input.what} did not place the actor in ${input.expectedOrganizationId}.`
  })
})

/** Require a non-200 refusal response with the exact Better Auth refusal code. */
const assertRefusal = Effect.fn("TrialAccounts.assertRefusal")(function* (input: {
  readonly origin: string
  readonly method: "GET" | "POST"
  readonly path: string
  readonly status: number
  readonly code: string
  readonly cookies?: Cookies.Cookies
  readonly body?: unknown
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: input.method,
    path: input.path,
    status: input.status,
    ...(P.isUndefined(input.cookies) ? {} : { cookies: input.cookies }),
    ...(P.isUndefined(input.body) ? {} : { body: input.body }),
    what: input.what
  })
  const refusal = yield* refusalOf({ response, what: input.what })
  yield* holds({
    ok: refusal.code === input.code,
    message: `${input.what} returned ${refusal.code} instead of ${input.code}.`
  })
})

/** Start a browser handoff from the given cookies and return the issued code. */
const startHandoff = Effect.fn("TrialAccounts.startHandoff")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly what: string
}): Effect.fn.Return<Redacted.Redacted<string>, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/browser-handoff/start",
    status: 200,
    cookies: input.cookies,
    body: {},
    what: input.what
  })
  const reply = yield* decoded({ response, schema: TokenReply, what: input.what })
  return reply.token
})

/** Verify one-time token browser handoff: cross-origin, racing redemption, reuse, sender sign-out and revoked session. */
const verifyBrowserHandoff = Effect.fn("TrialAccounts.verifyBrowserHandoff")(function* (input: {
  readonly origin: string
  readonly reviewerPassword: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const sender = yield* signInReviewerPrairie({ origin: input.origin, password: input.reviewerPassword })
  const token = yield* startHandoff({ origin: input.origin, cookies: sender, what: "Starting browser handoff" })

  const crossOrigin = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/browser-handoff/redeem",
    status: 403,
    headers: R.singleton("origin", "https://evil.example.test"),
    body: { token: Redacted.value(token) },
    what: "Cross-origin browser handoff redemption"
  })
  yield* decoded({
    response: crossOrigin,
    schema: CrossSiteRequest,
    what: "Cross-origin browser handoff redemption"
  })
  yield* holds({
    ok: Cookies.isEmpty(crossOrigin.cookies),
    message: "Cross-origin browser handoff redemption set a cookie."
  })

  const redeemOnce = (label: string) =>
    exchange({
      origin: input.origin,
      method: "POST",
      path: "/api/auth/browser-handoff/redeem",
      body: { token: Redacted.value(token) },
      what: label
    })
  const [raceA, raceB] = yield* Effect.all(
    [redeemOnce("Racing handoff redemption 1"), redeemOnce("Racing handoff redemption 2")],
    { concurrency: 2 }
  )
  const pair = [raceA, raceB]
  const winners = A.filter(pair, (res) => res.status === 200)
  const losers = A.filter(pair, (res) => res.status === 400)
  yield* holds({
    ok: winners.length === 1 && losers.length === 1,
    message: `Racing handoff redemptions returned statuses ${raceA.status} and ${raceB.status} instead of one 200 and one 400.`
  })
  const winnerResponse = winners[0]
  const loserResponse = losers[0]
  if (P.isUndefined(winnerResponse) || P.isUndefined(loserResponse)) {
    return yield* failed("Racing handoff redemptions produced missing response entries.")
  }
  const loserRefusal = yield* refusalOf({ response: loserResponse, what: "Losing racing handoff redemption" })
  yield* holds({
    ok: loserRefusal.code === "HANDOFF_REFUSED",
    message: `Losing racing handoff returned ${loserRefusal.code} instead of HANDOFF_REFUSED.`
  })
  const winnerStatus = yield* decoded({
    response: winnerResponse,
    schema: StatusReply,
    what: "Winning racing handoff redemption"
  })
  yield* holds({ ok: winnerStatus.status, message: "Winning handoff redemption returned status=false." })
  const receiver = kept({ held: Cookies.empty, response: winnerResponse })

  yield* assertRefusal({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/browser-handoff/redeem",
    status: 400,
    code: "HANDOFF_REFUSED",
    body: { token: Redacted.value(token) },
    what: "Reusing redeemed handoff code"
  })

  yield* assertSessionUser({
    origin: input.origin,
    cookies: receiver,
    expectedUserId: "usr_reviewer",
    what: "Receiving handoff session"
  })
  yield* assertIdentityOrganization({
    origin: input.origin,
    cookies: receiver,
    expectedOrganizationId: prairieId,
    what: "Receiving handoff organization"
  })

  yield* signOutJar({ origin: input.origin, cookies: sender, what: "Signing out handoff sender" })
  yield* assertSessionUser({
    origin: input.origin,
    cookies: receiver,
    expectedUserId: "usr_reviewer",
    what: "Receiving handoff session after sender sign-out"
  })

  const secondSender = yield* signInReviewerPrairie({ origin: input.origin, password: input.reviewerPassword })
  const revokedToken = yield* startHandoff({
    origin: input.origin,
    cookies: secondSender,
    what: "Starting handoff before sender sign-out"
  })
  yield* signOutJar({
    origin: input.origin,
    cookies: secondSender,
    what: "Signing out sender before handoff redemption"
  })
  yield* assertRefusal({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/browser-handoff/redeem",
    status: 400,
    code: "HANDOFF_REFUSED",
    body: { token: Redacted.value(revokedToken) },
    what: "Redeeming handoff code from signed-out session"
  })
  yield* signOutJar({ origin: input.origin, cookies: receiver, what: "Cleaning up handoff receiver session" })
  yield* Console.log(
    "Verified browser handoff single redemption, racing refusal, reuse refusal, cross-origin refusal, sender sign-out independence and revoked-session refusal."
  )
})

const saveUsername = Effect.fn("TrialAccounts.saveUsername")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly username: string
  readonly previous: string | null
  readonly status: number
  readonly what: string
}): Effect.fn.Return<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient> {
  return yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/username/claim",
    status: input.status,
    cookies: input.cookies,
    body: { username: input.username, previous: input.previous },
    what: input.what
  })
})

const signInUsername = Effect.fn("TrialAccounts.signInUsername")(function* (input: {
  readonly origin: string
  readonly username: string
  readonly password: Redacted.Redacted<string>
  readonly expectedUserId: string
  readonly what: string
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/sign-in/username",
    status: 200,
    challenge: true,
    body: { username: input.username, password: Redacted.value(input.password) },
    what: input.what
  })
  const cookies = kept({ held: Cookies.empty, response })
  yield* assertSessionUser({
    origin: input.origin,
    cookies,
    expectedUserId: input.expectedUserId,
    what: input.what
  })
  return cookies
})

/** Verify username claim, case-insensitive sign-in, collision refusal, rename, and released-name isolation. */
const verifyUsernames = Effect.fn("TrialAccounts.verifyUsernames")(function* (input: {
  readonly origin: string
  readonly reviewerPassword: Redacted.Redacted<string>
  readonly northlinePassword: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const reviewerCookies = yield* signInReviewerPrairie({ origin: input.origin, password: input.reviewerPassword })
  const claimed = yield* saveUsername({
    origin: input.origin,
    cookies: reviewerCookies,
    username: "trial.one",
    previous: null,
    status: 200,
    what: "Claiming trial.one for reviewer"
  })
  const claimedStatus = yield* decoded({ response: claimed, schema: StatusReply, what: "Claiming trial.one" })
  yield* holds({ ok: claimedStatus.status, message: "Claiming trial.one did not return status=true." })

  const currentRes = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/username/current",
    status: 200,
    cookies: reviewerCookies,
    what: "Reading reviewer's current username"
  })
  const current = yield* decoded({
    response: currentRes,
    schema: CurrentUsernameReply,
    what: "Reading reviewer's current username"
  })
  yield* holds({
    ok: current.username === "trial.one",
    message: "Current username did not read back as trial.one."
  })

  const upperSigned = yield* signInUsername({
    origin: input.origin,
    username: "TRIAL.ONE",
    password: input.reviewerPassword,
    expectedUserId: "usr_reviewer",
    what: "Signing in with uppercase username TRIAL.ONE"
  })
  yield* signOutJar({ origin: input.origin, cookies: upperSigned, what: "Signing out uppercase username session" })

  const northlineCookies = yield* signIn({
    origin: input.origin,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Northline member sign-in for username checks"
  })
  const collision = yield* saveUsername({
    origin: input.origin,
    cookies: northlineCookies,
    username: "TRIAL.ONE",
    previous: null,
    status: 409,
    what: "Colliding username claim by Northline member"
  })
  const collisionRefusal = yield* refusalOf({ response: collision, what: "Colliding username claim" })
  yield* holds({
    ok: collisionRefusal.code === "USERNAME_UNAVAILABLE",
    message: `Username collision returned ${collisionRefusal.code} instead of USERNAME_UNAVAILABLE.`
  })

  const stillReviewer = yield* signInUsername({
    origin: input.origin,
    username: "trial.one",
    password: input.reviewerPassword,
    expectedUserId: "usr_reviewer",
    what: "Verifying old username keeps working after collision"
  })
  yield* signOutJar({ origin: input.origin, cookies: stillReviewer, what: "Signing out post-collision check" })

  const renamed = yield* saveUsername({
    origin: input.origin,
    cookies: reviewerCookies,
    username: "trial_two",
    previous: "trial.one",
    status: 200,
    what: "Renaming reviewer username to trial_two"
  })
  const renamedStatus = yield* decoded({ response: renamed, schema: StatusReply, what: "Renaming username" })
  yield* holds({ ok: renamedStatus.status, message: "Renaming username did not return status=true." })

  const signedRenamed = yield* signInUsername({
    origin: input.origin,
    username: "trial_two",
    password: input.reviewerPassword,
    expectedUserId: "usr_reviewer",
    what: "Signing in with renamed username trial_two"
  })
  yield* signOutJar({ origin: input.origin, cookies: signedRenamed, what: "Signing out renamed username session" })

  const claimedReleased = yield* saveUsername({
    origin: input.origin,
    cookies: northlineCookies,
    username: "trial.one",
    previous: null,
    status: 200,
    what: "Claiming released username trial.one for Northline member"
  })
  const releasedStatus = yield* decoded({
    response: claimedReleased,
    schema: StatusReply,
    what: "Claiming released username"
  })
  yield* holds({ ok: releasedStatus.status, message: "Claiming released username did not return status=true." })

  const northlineByUsername = yield* signInUsername({
    origin: input.origin,
    username: "trial.one",
    password: input.northlinePassword,
    expectedUserId: "usr_northline_only",
    what: "Signing in as Northline member via released username"
  })
  yield* assertIdentityOrganization({
    origin: input.origin,
    cookies: northlineByUsername,
    expectedOrganizationId: northlineId,
    what: "Released username active organization"
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/organization/set-active",
    status: 403,
    cookies: northlineByUsername,
    body: { organizationId: prairieId },
    what: "Refusing Prairie access for Northline-only released-username holder"
  })
  yield* assertIdentityOrganization({
    origin: input.origin,
    cookies: northlineByUsername,
    expectedOrganizationId: northlineId,
    what: "Preserving Northline isolation after refused organization switch"
  })
  yield* signOutJar({ origin: input.origin, cookies: reviewerCookies, what: "Signing out reviewer username check" })
  yield* signOutJar({ origin: input.origin, cookies: northlineCookies, what: "Signing out Northline username check" })
  yield* signOutJar({
    origin: input.origin,
    cookies: northlineByUsername,
    what: "Signing out Northline username session"
  })
  yield* Console.log(
    "Verified username claim, case-insensitive sign-in, collision refusal, rename and released-name isolation."
  )
})

const rememberBrowserAccount = Effect.fn("TrialAccounts.rememberBrowserAccount")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly current: string
  readonly what: string
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/browser-accounts/remember",
    status: 200,
    cookies: input.cookies,
    body: { current: input.current },
    what: input.what
  })
  const reply = yield* decoded({ response, schema: StatusReply, what: input.what })
  yield* holds({ ok: reply.status, message: `${input.what} returned status=false.` })
  return kept({ held: input.cookies, response })
})

/** Verify multi-session switching across organizations, stale tab refusal, single removal and shared sign-out. */
const verifyMultiSession = Effect.fn("TrialAccounts.verifyMultiSession")(function* (input: {
  readonly origin: string
  readonly reviewerPassword: Redacted.Redacted<string>
  readonly northlinePassword: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const independent = yield* signInReviewerPrairie({ origin: input.origin, password: input.reviewerPassword })

  const sharedReviewer = yield* signInReviewerPrairie({ origin: input.origin, password: input.reviewerPassword })
  const sharedRememberedOne = yield* rememberBrowserAccount({
    origin: input.origin,
    cookies: sharedReviewer,
    current: "usr_reviewer",
    what: "Remembering reviewer on shared browser"
  })
  const sharedNorthlineSigned = yield* signInEmailInto({
    origin: input.origin,
    jar: sharedRememberedOne,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Signing in Northline member on shared browser"
  })
  const sharedBoth = yield* rememberBrowserAccount({
    origin: input.origin,
    cookies: sharedNorthlineSigned.cookies,
    current: "usr_northline_only",
    what: "Remembering Northline member on shared browser"
  })

  const listResponse = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/browser-accounts/list",
    status: 200,
    cookies: sharedBoth,
    what: "Listing accounts on shared browser"
  })
  const listed = yield* decoded({
    response: listResponse,
    schema: BrowserAccountsList,
    what: "Listing accounts on shared browser"
  })
  const accountIds = A.map(listed.accounts, (entry) => entry.id)
  yield* holds({
    ok:
      listed.current === "usr_northline_only" &&
      A.contains(accountIds, "usr_reviewer") &&
      A.contains(accountIds, "usr_northline_only"),
    message: "Shared browser account listing did not contain both expected accounts."
  })

  yield* assertRefusal({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/browser-accounts/select",
    status: 409,
    code: "BROWSER_ACCOUNT_CHANGED",
    cookies: sharedBoth,
    body: { current: "usr_reviewer", account: "usr_northline_only" },
    what: "Refusing stale browser tab selection"
  })

  const selectReviewer = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/browser-accounts/select",
    status: 200,
    cookies: sharedBoth,
    body: { current: "usr_northline_only", account: "usr_reviewer" },
    what: "Switching active browser account to reviewer"
  })
  const selectReply = yield* decoded({
    response: selectReviewer,
    schema: StatusReply,
    what: "Switching active browser account to reviewer"
  })
  yield* holds({ ok: selectReply.status, message: "Account switch returned status=false." })
  const sharedSwitched = kept({ held: sharedBoth, response: selectReviewer })
  yield* assertIdentityOrganization({
    origin: input.origin,
    cookies: sharedSwitched,
    expectedOrganizationId: prairieId,
    what: "Switched reviewer organization on shared browser"
  })

  const removed = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/browser-accounts/remove",
    status: 200,
    cookies: sharedSwitched,
    body: { current: "usr_reviewer", account: "usr_northline_only" },
    what: "Removing inactive Northline session from shared browser"
  })
  const sharedAfterRemove = kept({ held: sharedSwitched, response: removed })
  yield* assertRefusal({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/browser-accounts/select",
    status: 409,
    code: "BROWSER_ACCOUNT_CHANGED",
    cookies: sharedAfterRemove,
    body: { current: "usr_reviewer", account: "usr_northline_only" },
    what: "Selecting revoked browser account"
  })
  yield* assertSignedOut({
    origin: input.origin,
    cookies: sharedBoth,
    what: "Removed Northline session on pre-removal jar"
  })
  yield* assertSessionUser({
    origin: input.origin,
    cookies: sharedAfterRemove,
    expectedUserId: "usr_reviewer",
    what: "Reviewer stays active after removing other session"
  })

  const reAdded = yield* signInEmailInto({
    origin: input.origin,
    jar: sharedAfterRemove,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Re-adding Northline member on shared browser"
  })
  const sharedReloaded = yield* rememberBrowserAccount({
    origin: input.origin,
    cookies: reAdded.cookies,
    current: "usr_northline_only",
    what: "Remembering re-added Northline member"
  })
  const signedOutShared = yield* signOutJar({
    origin: input.origin,
    cookies: sharedReloaded,
    what: "Signing out all accounts on shared browser"
  })
  yield* assertSignedOut({
    origin: input.origin,
    cookies: signedOutShared,
    what: "Shared browser session after sign-out"
  })
  const remainingRes = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/browser-accounts/remaining",
    status: 200,
    cookies: signedOutShared,
    what: "Remaining accounts after full browser sign-out"
  })
  const remaining = yield* decoded({
    response: remainingRes,
    schema: RemainingAccountsReply,
    what: "Remaining accounts after full browser sign-out"
  })
  yield* holds({
    ok: A.isReadonlyArrayEmpty(remaining.accounts),
    message: "Shared browser still offered remaining accounts after full sign-out."
  })
  yield* assertSessionUser({
    origin: input.origin,
    cookies: independent,
    expectedUserId: "usr_reviewer",
    what: "Independent browser stays signed in after shared browser sign-out"
  })
  yield* signOutJar({ origin: input.origin, cookies: independent, what: "Cleaning up independent browser session" })
  yield* Console.log(
    "Verified multi-session switching across organizations, stale-tab refusal, single-session removal and browser-wide sign-out preserving independent browsers."
  )
})

/** Enroll TOTP for an already signed-in credential user and return URI + 10 single-use backup codes. */
const enrollTotp = Effect.fn("TrialAccounts.enrollTotp")(function* (input: {
  readonly origin: string
  readonly jar: Cookies.Cookies
  readonly password: Redacted.Redacted<string>
  readonly what: string
}): Effect.fn.Return<
  {
    readonly cookies: Cookies.Cookies
    readonly totpURI: string
    readonly backupCodes: ReadonlyArray<string>
  },
  CommandFailed,
  HttpClient.HttpClient
> {
  const enableResponse = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/two-factor/enable",
    status: 200,
    cookies: input.jar,
    body: { password: Redacted.value(input.password) },
    what: `Enabling two-factor for ${input.what}`
  })
  const enabled = yield* decoded({
    response: enableResponse,
    schema: TwoFactorEnableReply,
    what: `Enabling two-factor for ${input.what}`
  })
  yield* holds({
    ok: enabled.backupCodes.length === 10,
    message: `${input.what} received ${enabled.backupCodes.length} backup codes instead of 10.`
  })
  const code = yield* totpNow(enabled.totpURI)
  const verifyResponse = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/two-factor/verify-totp",
    status: 200,
    cookies: input.jar,
    body: { code },
    what: `Verifying initial TOTP for ${input.what}`
  })
  return {
    cookies: kept({ held: input.jar, response: verifyResponse }),
    totpURI: enabled.totpURI,
    backupCodes: enabled.backupCodes
  }
})

/** Start password sign-in and assert a second-factor challenge is issued, returning updated cookies. */
const startTwoFactorChallenge = Effect.fn("TrialAccounts.startTwoFactorChallenge")(function* (input: {
  readonly origin: string
  readonly jar: Cookies.Cookies
  readonly email: string
  readonly password: Redacted.Redacted<string>
  readonly what: string
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const signed = yield* signInEmailInto(input)
  yield* decoded({
    response: signed.response,
    schema: TwoFactorChallengeReply,
    what: `${input.what} two-factor challenge`
  })
  return signed.cookies
})

/** Complete an active second-factor challenge with a TOTP code. */
const completeTotpChallenge = Effect.fn("TrialAccounts.completeTotpChallenge")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly totpURI: string
  readonly trustDevice: boolean
  readonly what: string
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const code = yield* totpNow(input.totpURI)
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/two-factor/verify-totp",
    status: 200,
    cookies: input.cookies,
    body: { code, trustDevice: input.trustDevice },
    what: input.what
  })
  return kept({ held: input.cookies, response })
})

/** Verify two-factor enrollment, TOTP challenge, single-use backup codes and trust revocation on sign-out. */
const verifyTwoFactorChallenges = Effect.fn("TrialAccounts.verifyTwoFactorChallenges")(function* (input: {
  readonly origin: string
  readonly northlinePassword: Redacted.Redacted<string>
}): Effect.fn.Return<
  { readonly keptTrustedBrowser: Cookies.Cookies; readonly totpURI: string },
  CommandFailed,
  HttpClient.HttpClient
> {
  const northlineSeed = yield* signIn({
    origin: input.origin,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Northline member sign-in for two-factor enrollment"
  })
  const enrolled = yield* enrollTotp({
    origin: input.origin,
    jar: northlineSeed,
    password: input.northlinePassword,
    what: "Northline member"
  })
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/two-factor/disable",
    status: 404,
    cookies: enrolled.cookies,
    body: { password: Redacted.value(input.northlinePassword) },
    what: "Closed self-service two-factor disable route"
  })
  yield* signOutJar({ origin: input.origin, cookies: enrolled.cookies, what: "Signing out post-enrollment session" })

  const trustedChallenge = yield* startTwoFactorChallenge({
    origin: input.origin,
    jar: Cookies.empty,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Trusted browser challenge"
  })
  const trustedBrowser = yield* completeTotpChallenge({
    origin: input.origin,
    cookies: trustedChallenge,
    totpURI: enrolled.totpURI,
    trustDevice: true,
    what: "Trusting browser via TOTP"
  })

  const signOutChallenge = yield* startTwoFactorChallenge({
    origin: input.origin,
    jar: Cookies.empty,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Sign-out browser challenge"
  })
  const trustedToRevoke = yield* completeTotpChallenge({
    origin: input.origin,
    cookies: signOutChallenge,
    totpURI: enrolled.totpURI,
    trustDevice: true,
    what: "Trusting browser before sign-out revocation"
  })
  const verifiedRevokeTrust = yield* signInEmailInto({
    origin: input.origin,
    jar: trustedToRevoke,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Confirming second browser trust before sign-out revocation"
  })
  yield* decoded({
    response: verifiedRevokeTrust.response,
    schema: SessionInfo,
    what: "Confirming second browser trust before sign-out revocation"
  })
  const afterTrustSignOut = yield* signOutJar({
    origin: input.origin,
    cookies: verifiedRevokeTrust.cookies,
    what: "Signing out browser to revoke device trust"
  })

  const postSignOutChallenge = yield* startTwoFactorChallenge({
    origin: input.origin,
    jar: afterTrustSignOut,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Requiring second-factor challenge after sign-out revoked trust"
  })
  const firstBackup = enrolled.backupCodes[0]
  const secondBackup = enrolled.backupCodes[1]
  if (P.isUndefined(firstBackup) || P.isUndefined(secondBackup)) {
    return yield* failed("Enrollment returned fewer than two backup codes.")
  }
  const backupRes = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/two-factor/verify-backup-code",
    status: 200,
    cookies: postSignOutChallenge,
    body: { code: firstBackup },
    what: "Redeeming first backup code"
  })
  const afterBackup = yield* signOutJar({
    origin: input.origin,
    cookies: kept({ held: postSignOutChallenge, response: backupRes }),
    what: "Signing out after first backup code"
  })

  const replayChallenge = yield* startTwoFactorChallenge({
    origin: input.origin,
    jar: afterBackup,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Challenging before backup-code reuse check"
  })
  yield* assertRefusal({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/two-factor/verify-backup-code",
    status: 401,
    code: "INVALID_BACKUP_CODE",
    cookies: replayChallenge,
    body: { code: firstBackup },
    what: "Refusing reused backup code"
  })
  const secondBackupRes = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/two-factor/verify-backup-code",
    status: 200,
    cookies: replayChallenge,
    body: { code: secondBackup },
    what: "Completing sign-in with second backup code"
  })
  yield* signOutJar({
    origin: input.origin,
    cookies: kept({ held: replayChallenge, response: secondBackupRes }),
    what: "Signing out after second backup code"
  })

  const trustedReSignIn = yield* signInEmailInto({
    origin: input.origin,
    jar: trustedBrowser,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Signing in again on still-trusted browser"
  })
  const trustedSession = yield* decoded({
    response: trustedReSignIn.response,
    schema: SessionInfo,
    what: "Signing in without challenge on still-trusted browser"
  })
  yield* holds({
    ok: trustedSession.user.id === "usr_northline_only",
    message: "Trusted browser did not bypass the second-factor challenge."
  })
  return { keptTrustedBrowser: trustedReSignIn.cookies, totpURI: enrolled.totpURI }
})

/** Operator reviews one target email, asserts the resolved user id, and resets their authenticator. */
const reviewAndReset = Effect.fn("TrialAccounts.reviewAndReset")(function* (input: {
  readonly origin: string
  readonly operatorCookies: Cookies.Cookies
  readonly email: string
  readonly expectedUserId: string
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const reviewRes = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/account-recovery/review",
    status: 200,
    cookies: input.operatorCookies,
    body: { email: input.email },
    what: `${input.what} review`
  })
  const target = yield* decoded({
    response: reviewRes,
    schema: RecoveryReviewReply,
    what: `${input.what} review`
  })
  yield* holds({
    ok: target.id === input.expectedUserId,
    message: `${input.what} review resolved ${target.id} instead of ${input.expectedUserId}.`
  })
  const resetRes = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/account-recovery/reset",
    status: 200,
    cookies: input.operatorCookies,
    body: {
      target: target.id,
      factorId: target.factorId,
      operationId: SecureRandom.uuidV4Unsafe(),
      identityVerified: true
    },
    what: `${input.what} reset`
  })
  const resetStatus = yield* decoded({
    response: resetRes,
    schema: StatusReply,
    what: `${input.what} reset`
  })
  yield* holds({ ok: resetStatus.status, message: `${input.what} reset returned status=false.` })
})

/** Read account-recovery activity and check caller privilege plus the single expected operator reset entry. */
const assertRecoveryActivity = Effect.fn("TrialAccounts.assertRecoveryActivity")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly path: string
  readonly expectedCanReview: boolean
  readonly expectedActorId: string
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: input.path,
    status: 200,
    cookies: input.cookies,
    what: input.what
  })
  const activity = yield* decoded({
    response,
    schema: RecoveryActivityReply,
    what: input.what
  })
  yield* holds({
    ok:
      activity.canReview === input.expectedCanReview &&
      activity.entries.length === 1 &&
      activity.entries[0]?.actorId === input.expectedActorId,
    message: `${input.what} did not match expected recovery activity.`
  })
})

/** Return whether a decoded organization activity entry exposes operator recovery internals. */
const entryLeaksRecovery = (entry: AuditTrail[number]): boolean => {
  const actingOperator: string = O.getOrElse(entry.operator, () => "")
  const fields: ReadonlyArray<string> = [entry.actorId, entry.action, entry.detail, actingOperator]
  return A.some(
    fields,
    (field) =>
      Str.includes("usr_operator")(field) || Str.includes("authenticator")(field) || Str.includes("recovery")(field)
  )
}

/** Verify second-operator approval, member reset, shared-browser recovery, and private activity vs org feed. */
const verifyOperatorRecovery = Effect.fn("TrialAccounts.verifyOperatorRecovery")(function* (input: {
  readonly origin: string
  readonly reviewerPassword: Redacted.Redacted<string>
  readonly operatorPassword: Redacted.Redacted<string>
  readonly operatorTwoPassword: Redacted.Redacted<string>
  readonly northlinePassword: Redacted.Redacted<string>
  readonly keptTrustedBrowser: Cookies.Cookies
  readonly totpURI: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const opOneInitial = yield* signIn({
    origin: input.origin,
    email: operator,
    password: input.operatorPassword,
    what: "Operator 1 sign-in for two-factor enrollment"
  })
  const opOneEnrolled = yield* enrollTotp({
    origin: input.origin,
    jar: opOneInitial,
    password: input.operatorPassword,
    what: "Operator 1"
  })
  yield* assertRefusal({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/account-recovery/review",
    status: 403,
    code: "RECOVERY_FORBIDDEN",
    cookies: opOneEnrolled.cookies,
    body: { email: operator },
    what: "Refusing operator self-recovery review"
  })

  const opTwoCookies = yield* signIn({
    origin: input.origin,
    email: operatorTwo,
    password: input.operatorTwoPassword,
    what: "Second named operator sign-in"
  })
  yield* reviewAndReset({
    origin: input.origin,
    operatorCookies: opTwoCookies,
    email: operator,
    expectedUserId: "usr_operator",
    what: "Second operator on first operator"
  })

  yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/account-recovery/activity",
    status: 401,
    cookies: opOneEnrolled.cookies,
    what: "Revoked operator session after reset"
  })
  const opOneRecovered = yield* signIn({
    origin: input.origin,
    email: operator,
    password: input.operatorPassword,
    what: "First operator signing in after authenticator reset"
  })
  yield* assertRecoveryActivity({
    origin: input.origin,
    cookies: opOneRecovered,
    path: "/api/auth/account-recovery/activity",
    expectedCanReview: true,
    expectedActorId: "usr_operator_two",
    what: "First operator reading own recovery activity"
  })
  yield* signOutJar({ origin: input.origin, cookies: opTwoCookies, what: "Signing out second operator" })

  const sharedReviewer = yield* signInReviewerPrairie({ origin: input.origin, password: input.reviewerPassword })
  const recoverySharedOne = yield* rememberBrowserAccount({
    origin: input.origin,
    cookies: sharedReviewer,
    current: "usr_reviewer",
    what: "Remembering reviewer on shared browser before member reset"
  })
  const sharedNorthlineChallenge = yield* startTwoFactorChallenge({
    origin: input.origin,
    jar: recoverySharedOne,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Signing Northline member into shared browser with TOTP"
  })
  const sharedNorthlineVerified = yield* completeTotpChallenge({
    origin: input.origin,
    cookies: sharedNorthlineChallenge,
    totpURI: input.totpURI,
    trustDevice: false,
    what: "Completing Northline TOTP sign-in on shared browser"
  })
  const recoveryShared = yield* rememberBrowserAccount({
    origin: input.origin,
    cookies: sharedNorthlineVerified,
    current: "usr_northline_only",
    what: "Remembering Northline member on shared browser before reset"
  })

  yield* reviewAndReset({
    origin: input.origin,
    operatorCookies: opOneRecovered,
    email: northlineOnly,
    expectedUserId: "usr_northline_only",
    what: "Operator on Northline member"
  })

  yield* assertSignedOut({
    origin: input.origin,
    cookies: input.keptTrustedBrowser,
    what: "Trusted Northline browser after operator reset"
  })
  yield* assertSignedOut({
    origin: input.origin,
    cookies: recoveryShared,
    what: "Active Northline session on shared browser after operator reset"
  })
  const sharedRemainingRes = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/browser-accounts/remaining",
    status: 200,
    cookies: recoveryShared,
    what: "Reading remaining accounts on shared browser after reset"
  })
  const sharedRemaining = yield* decoded({
    response: sharedRemainingRes,
    schema: RemainingAccountsReply,
    what: "Reading remaining accounts on shared browser after reset"
  })
  const remainingIds = A.map(sharedRemaining.accounts, (entry) => entry.id)
  yield* holds({
    ok: A.contains(remainingIds, "usr_reviewer") && !A.contains(remainingIds, "usr_northline_only"),
    message: "Shared browser remaining accounts did not isolate reviewer from reset member."
  })
  const continuedRes = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/browser-accounts/continue",
    status: 200,
    cookies: recoveryShared,
    body: { account: "usr_reviewer" },
    what: "Continuing as reviewer on shared browser after member reset"
  })
  const recoverySharedContinued = kept({ held: recoveryShared, response: continuedRes })
  yield* assertSessionUser({
    origin: input.origin,
    cookies: recoverySharedContinued,
    expectedUserId: "usr_reviewer",
    what: "Continuing reviewer on shared browser"
  })
  yield* signOutJar({ origin: input.origin, cookies: recoverySharedContinued, what: "Cleaning up continued browser" })

  const northlineRecovered = yield* signIn({
    origin: input.origin,
    email: northlineOnly,
    password: input.northlinePassword,
    what: "Northline member password sign-in after operator reset"
  })
  const settingsRes = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/authenticator/settings",
    status: 200,
    cookies: northlineRecovered,
    what: "Reading authenticator settings after reset"
  })
  const settings = yield* decoded({
    response: settingsRes,
    schema: AuthenticatorSettingsReply,
    what: "Reading authenticator settings after reset"
  })
  yield* holds({
    ok: !settings.enabled && settings.hasPassword,
    message: "Recovered member authenticator settings did not show enabled=false."
  })

  yield* assertRecoveryActivity({
    origin: input.origin,
    cookies: northlineRecovered,
    path: "/api/auth/account-recovery/activity",
    expectedCanReview: false,
    expectedActorId: "usr_operator",
    what: "Recovered member reading own recovery activity"
  })
  yield* assertRecoveryActivity({
    origin: input.origin,
    cookies: opOneRecovered,
    path: "/api/auth/account-recovery/activity?target=usr_northline_only",
    expectedCanReview: true,
    expectedActorId: "usr_operator",
    what: "Operator reading member recovery activity"
  })

  const reviewerCheck = yield* signInReviewerPrairie({ origin: input.origin, password: input.reviewerPassword })
  yield* assertRefusal({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/account-recovery/activity?target=usr_northline_only",
    status: 403,
    code: "RECOVERY_FORBIDDEN",
    cookies: reviewerCheck,
    what: "Non-operator organization admin reading member recovery activity"
  })

  const reviewerNorthline = yield* selectOrganization({
    origin: input.origin,
    cookies: reviewerCheck,
    organizationId: northlineId,
    what: "Selecting Northline to check organization feed privacy"
  })
  const orgActivityRes = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/v1/activity",
    status: 200,
    cookies: reviewerNorthline,
    what: "Reading Northline organization activity feed"
  })
  const orgActivity = yield* decoded({
    response: orgActivityRes,
    schema: AuditTrail,
    what: "Reading Northline organization activity feed"
  })
  yield* holds({
    ok: !A.some(orgActivity, entryLeaksRecovery),
    message: "Organization activity feed leaked private account recovery details."
  })

  yield* signOutJar({ origin: input.origin, cookies: opOneRecovered, what: "Signing out operator 1" })
  yield* signOutJar({
    origin: input.origin,
    cookies: northlineRecovered,
    what: "Signing out recovered Northline member"
  })
  yield* signOutJar({ origin: input.origin, cookies: reviewerNorthline, what: "Signing out reviewer" })
  yield* Console.log(
    "Verified two-factor enrollment, TOTP challenge, backup-code single use, trust revocation, second-operator self-recovery approval, shared-browser preservation and private recovery activity."
  )
})

const verifyExpiredHandoff = Effect.fn("TrialAccounts.verifyExpiredHandoff")(function* (input: {
  readonly origin: string
  readonly sender: Cookies.Cookies
  readonly startedAt: DateTime.Utc
  readonly token: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const deadline = DateTime.add(input.startedAt, { minutes: 3, seconds: 15 })
  const now = yield* DateTime.now
  const waitMs = Math.max(0, DateTime.toEpochMillis(deadline) - DateTime.toEpochMillis(now))
  if (waitMs > 0) yield* Duration.millis(waitMs).pipe(Effect.sleep)
  yield* assertSessionUser({
    origin: input.origin,
    cookies: input.sender,
    expectedUserId: "usr_reviewer",
    what: "Expiring handoff sender remains signed in"
  })
  yield* assertRefusal({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/browser-handoff/redeem",
    status: 400,
    code: "HANDOFF_REFUSED",
    body: { token: Redacted.value(input.token) },
    what: "Refusing expired browser handoff code"
  })
  yield* signOutJar({
    origin: input.origin,
    cookies: input.sender,
    what: "Cleaning up expiring handoff sender session"
  })
  yield* Console.log("Verified expired browser handoff code is refused while issuing session stays valid.")
})

const startExpiringHandoff = Effect.fn("TrialAccounts.startExpiringHandoff")(function* (input: {
  readonly origin: string
  readonly reviewerPassword: Redacted.Redacted<string>
}): Effect.fn.Return<
  {
    readonly sender: Cookies.Cookies
    readonly startedAt: DateTime.Utc
    readonly token: Redacted.Redacted<string>
  },
  CommandFailed,
  HttpClient.HttpClient
> {
  const sender = yield* signInReviewerPrairie({ origin: input.origin, password: input.reviewerPassword })
  const token = yield* startHandoff({
    origin: input.origin,
    cookies: sender,
    what: "Starting expiring browser handoff"
  })
  const startedAt = yield* DateTime.now
  return { sender, startedAt, token }
})

const journey = Effect.fn("TrialAccounts.journey")(
  function* (input: {
    readonly expiry: boolean
    readonly screens: boolean
  }): Effect.fn.Return<void, CommandFailed | Config.ConfigError, HttpClient.HttpClient> {
    const { origin, reviewerPassword, operatorPassword } = yield* trialCredentials
    const operatorTwoPassword = yield* Config.Redacted("AUTH_INTEGRATION_OPERATOR_TWO_PASSWORD")
    const northlinePassword = yield* Config.Redacted("AUTH_INTEGRATION_NORTHLINE_PASSWORD")

    const expiringCheck = yield* input.expiry
      ? startExpiringHandoff({ origin, reviewerPassword }).pipe(Effect.asSome)
      : Effect.succeedNone

    yield* verifyBrowserHandoff({ origin, reviewerPassword })
    yield* verifyUsernames({ origin, reviewerPassword, northlinePassword })
    yield* verifyMultiSession({ origin, reviewerPassword, northlinePassword })
    const { keptTrustedBrowser, totpURI } = yield* verifyTwoFactorChallenges({ origin, northlinePassword })
    yield* verifyOperatorRecovery({
      origin,
      reviewerPassword,
      operatorPassword,
      operatorTwoPassword,
      northlinePassword,
      keptTrustedBrowser,
      totpURI
    })

    if (input.screens) {
      yield* verifyAuthenticatorScreens({
        origin,
        operatorPassword,
        northlinePassword,
        computeTotp: totpNow
      }).pipe(Effect.scoped)
    }

    yield* O.match(expiringCheck, {
      onNone: () => Effect.void,
      onSome: (pending) => verifyExpiredHandoff({ origin, ...pending })
    })
  },
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" })
)

/**
 * Exercise account flows (browser handoff, username, multi-session, two-factor and operator recovery) on the stage.
 *
 * @category commands
 */
export const authTrialAccountsCommand = Command.make(
  "trial-accounts",
  {
    expiry: Flag.Boolean("expiry").pipe(
      Flag.withDefault(true),
      Flag.withDescription("Wait out one browser handoff code's three-minute lifetime and check expiry refusal")
    ),
    screens: Flag.Boolean("screens").pipe(
      Flag.withDefault(false),
      Flag.withDescription("Drive the Two Factor and Operator Recovery screens in headless Chromium on the stage")
    )
  },
  journey
).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription(
    "Verify username, two-factor, operator recovery, multi-session and browser handoff on the integration stage"
  ),
  example({ does: "Exercises account flows and operator recovery on the integration stage" })
)

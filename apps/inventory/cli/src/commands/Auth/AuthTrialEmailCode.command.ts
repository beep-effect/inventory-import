/**
 * On the deployed integration stage: Sign-in codes, address verification, email change, password reset, and
 * organization invitation emails go out through the stage's Resend sender to `delivered@resend.dev` (and labeled
 * `+verify`, `+changed`, `+invite` sink addresses) and are read back through Resend's API (`GET /emails/{id}`) with
 * a read key only this command's step holds (`RESEND_READ_API_KEY`). The command exercises unverified-account
 * refusals, address verification, email change, password reset (HIBP + wrong/reuse refusal + sign-in), invitation
 * delivery, unknown-address refusal, and five-minute expiry.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import * as Resend from "@distilled.cloud/resend"

import { Email } from "@beep/schema/Email"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import {
  decoded,
  failed,
  holds,
  kept,
  labeledTrialMailbox,
  prairieId,
  refusalOf,
  reviewer,
  send,
  signIn,
  signInReviewerPrairie,
  trialOrigin
} from "./TrialSite.task.ts"

const codeSubject = "Your Inventory sign-in code"
const invitationSubject = "Invitation to an Inventory organization"
const codeInText = /sign-in code is (\d{6})\./
/** One more than the stage's five-minute code lifetime. */
const pastLifetime = Duration.sum(Duration.minutes(5), Duration.seconds(15))
/** Twelve characters, the stage's minimum, so the length check passes and Have I Been Pwned decides: a breached one. */
const breachedPassword = "password1234"
/** Clean twenty-six character replacement password set by the password-reset check. */
const cleanResetPassword = "dana-reset-passphrase-2026"
/** Alternate clean password used when proving a reset code cannot be reused. */
const secondResetPassword = "another-reset-passphrase-2026"

/** The code purposes Better Auth's email-code plugin sends. */
// literal-case: Better Auth's email-code `type` values, spelled as its plugin sends them
const Purpose = LiteralKit(["sign-in", "email-verification", "forget-password"]).pipe(
  $I.annotate("Purpose", { description: "A code purpose Better Auth's email-code plugin sends" })
)
type Purpose = typeof Purpose.Type

/** Active session user fields read back after changing an address. */
class SessionSnapshot extends S.Opaque<SessionSnapshot, { readonly brand: unique symbol }>()(
  S.Struct({
    user: S.Struct({
      email: S.RedactedFromValue(S.String).pipe(
        S.annotateKey({ description: "The active session user's redacted email address" })
      ),
      emailVerified: S.Boolean.pipe(S.annotateKey({ description: "Whether the active email address is verified" }))
    }).pipe(S.annotateKey({ description: "The signed-in user on the active session" }))
  }).pipe($I.annotate("SessionSnapshot", { description: "Session user state returned by /api/auth/get-session" }))
) {}

interface DecodedSessionSnapshot {
  readonly user: {
    readonly email: Redacted.Redacted<string>
    readonly emailVerified: boolean
  }
}

/** Created invitation identifier returned by `/api/auth/organization/invite-member`. */
class InvitationCreated extends S.Opaque<InvitationCreated, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The created organization invitation identifier" }))
  }).pipe(
    $I.annotate("InvitationCreated", { description: "Invitation response from /api/auth/organization/invite-member" })
  )
) {}

type Inbox = {
  readonly origin: string
  readonly mailbox: string
}

type InboxWindow = {
  readonly since: DateTime.Utc
  readonly before: HashSet.HashSet<string>
}

const unread = () => failed("Resend could not read the stage's sent mail with the read key (RESEND_READ_API_KEY).")

const wrongCodeOf = (code: Redacted.Redacted<string>): string =>
  Redacted.value(code) === "000000" ? "111111" : "000000"

const requireLabeled = ({
  mailbox,
  label
}: {
  readonly mailbox: string
  readonly label: string
}): Effect.Effect<string, CommandFailed> =>
  labeledTrialMailbox({ mailbox, label }).pipe(
    Effect.fromOption,
    Effect.mapError(() => failed("Step 7 requires a plain @resend.dev test mailbox in AUTH_INTEGRATION_MAILBOX."))
  )

/** Recent mail read from Resend; used for pre-request snapshots and verifying no unverified code was sent. */
const recentMail = Resend.listEmails({ limit: 20 }).pipe(
  Effect.retry({ times: 4, schedule: Schedule.spaced("2 seconds") }),
  Effect.mapError(unread)
)

/** The ids of the mail Resend lists now: a later lookup takes only a message that is not among them. */
const listedIds = recentMail.pipe(Effect.map(({ data }) => HashSet.fromIterable(A.map(data, (mail) => mail.id))))

const inboxWindow: Effect.Effect<InboxWindow, CommandFailed, Resend.ResendOpContext> = Effect.gen(function* () {
  const since = yield* DateTime.now.pipe(Effect.map(DateTime.subtract({ seconds: 5 })))
  const before = yield* listedIds
  return { since, before }
})

type ListedMail = {
  readonly id: string
  readonly to: ReadonlyArray<string>
  readonly subject: string
  readonly created_at: string
}

const matchingMail = (input: {
  readonly data: ReadonlyArray<ListedMail>
  readonly mailbox: string
  readonly subject: string
  readonly since: DateTime.Utc
  readonly before: HashSet.HashSet<string>
}): O.Option<ListedMail> => {
  const target = Str.toLowerCase(input.mailbox)
  return A.findFirst(
    input.data,
    (mail) =>
      !HashSet.has(input.before, mail.id) &&
      A.some(mail.to, (recipient) => Str.toLowerCase(recipient) === target) &&
      mail.subject === input.subject &&
      O.exists(DateTime.make(mail.created_at), DateTime.isGreaterThanOrEqualTo(input.since))
  )
}

/**
 * The newest mail to `mailbox` with `subject` sent at or after `since` and not listed before the request, read
 * through Resend (`GET /emails` then `GET /emails/{id}`).
 */
const deliveredMail = Effect.fn("TrialEmailCode.deliveredMail")(function* (input: {
  readonly mailbox: string
  readonly subject: string
  readonly since: DateTime.Utc
  readonly before: HashSet.HashSet<string>
}): Effect.fn.Return<string, CommandFailed, Resend.ResendOpContext> {
  const newest = Resend.listEmails({ limit: 20 }).pipe(
    Effect.mapError(unread),
    Effect.flatMap(({ data }) =>
      matchingMail({
        data,
        mailbox: input.mailbox,
        subject: input.subject,
        since: input.since,
        before: input.before
      }).pipe(
        Effect.fromOption,
        Effect.mapError(() => failed("Resend lists no matching mail sent to the mailbox since the request."))
      )
    ),
    Effect.retry({ times: 8, schedule: Schedule.spaced("5 seconds") })
  )
  const listed = yield* newest
  const mail = yield* Resend.getEmail({ email_id: listed.id }).pipe(
    Effect.retry({ times: 4, schedule: Schedule.spaced("2 seconds") }),
    Effect.mapError(unread)
  )
  return yield* O.fromNullishOr(mail.text).pipe(
    Effect.fromOption,
    Effect.mapError(() => failed("The delivered mail carries no text body."))
  )
})

const assertNoCodeDelivered = Effect.fn("TrialEmailCode.assertNoCodeDelivered")(function* (
  input: InboxWindow & { readonly mailbox: string; readonly what: string }
): Effect.fn.Return<void, CommandFailed, Resend.ResendOpContext> {
  const { data } = yield* recentMail
  const leaked = matchingMail({
    data,
    mailbox: input.mailbox,
    subject: codeSubject,
    since: input.since,
    before: input.before
  })
  if (O.isSome(leaked)) return yield* failed(`${input.what} delivered a code mail to the unverified address.`)
})

/** Extract the six-digit code from the newest code mail delivered to `mailbox` after `since`. */
const deliveredCode = Effect.fn("TrialEmailCode.deliveredCode")(function* (
  input: InboxWindow & { readonly mailbox: string }
): Effect.fn.Return<Redacted.Redacted<string>, CommandFailed, Resend.ResendOpContext> {
  const text = yield* deliveredMail({ ...input, subject: codeSubject })
  const code = Str.match(codeInText)(text).pipe(O.flatMap((match) => O.fromUndefinedOr(match[1])))
  if (O.isNone(code)) return yield* failed("The delivered mail carries no six-digit code.")
  return Redacted.make(code.value)
})

/** Ask the stage for a code and read it from the mail Resend sent. */
const requested = Effect.fn("TrialEmailCode.requested")(function* (
  input: Inbox & { readonly type: Purpose }
): Effect.fn.Return<Redacted.Redacted<string>, CommandFailed, HttpClient.HttpClient | Resend.ResendOpContext> {
  const window = yield* inboxWindow
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/email-otp/send-verification-otp",
    status: 200,
    challenge: true,
    body: { email: input.mailbox, type: input.type },
    what: `A ${input.type} code request`
  })
  return yield* deliveredCode({ ...window, mailbox: input.mailbox })
})

/** POST to `path`, assert HTTP `status`, and verify `refusal` when provided. */
const postChecked = Effect.fn("TrialEmailCode.postChecked")(function* (input: {
  readonly origin: string
  readonly path: string
  readonly body: unknown
  readonly status: number
  readonly what: string
  readonly cookies?: Cookies.Cookies
  readonly challenge?: boolean
  readonly refusal?: string
}): Effect.fn.Return<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: input.path,
    status: input.status,
    body: input.body,
    what: input.what,
    ...(input.cookies === undefined ? {} : { cookies: input.cookies }),
    ...(input.challenge === undefined ? {} : { challenge: input.challenge })
  })
  if (input.refusal !== undefined) {
    const refused = yield* refusalOf({ response, what: input.what })
    yield* holds({ ok: refused.code === input.refusal, message: `${input.what} was not refused as expected.` })
  }
  return response
})

/** Sign in with `code` and expect `status`; a refusal must carry `refusal`. */
const redeemed = Effect.fn("TrialEmailCode.redeemed")(function* (
  input: Inbox & {
    readonly code: Redacted.Redacted<string>
    readonly status: number
    readonly refusal: O.Option<string>
    readonly what: string
  }
): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient> {
  const response = yield* postChecked({
    origin: input.origin,
    path: "/api/auth/sign-in/email-otp",
    status: input.status,
    challenge: true,
    body: { email: input.mailbox, otp: Redacted.value(input.code) },
    what: input.what,
    ...(O.isSome(input.refusal) ? { refusal: input.refusal.value } : {})
  })
  return O.isSome(input.refusal) ? Cookies.empty : kept({ held: Cookies.empty, response })
})

const readSessionSnapshot = Effect.fn("TrialEmailCode.readSessionSnapshot")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly what: string
}): Effect.fn.Return<DecodedSessionSnapshot, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/get-session",
    cookies: input.cookies,
    status: 200,
    what: input.what
  })
  return yield* decoded({ response, schema: SessionSnapshot, what: input.what })
})

/** Prove sign-in OTP delivery, single use, reuse refusal, and unknown-address non-creation. */
const verifySignInAndUnknown = Effect.fn("TrialEmailCode.verifySignInAndUnknown")(function* (
  inbox: Inbox
): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient | Resend.ResendOpContext> {
  const code = yield* requested({ ...inbox, type: "sign-in" })
  yield* Console.log("Resend delivered Dana's sign-in code to the mailbox and returned its text.")
  yield* redeemed({ ...inbox, code, status: 200, refusal: O.none(), what: "Redeeming the code" })
  yield* redeemed({ ...inbox, code, status: 400, refusal: O.some("INVALID_OTP"), what: "Redeeming the code again" })
  yield* Console.log("Redeemed the code once (HTTP 200); the second use was refused (HTTP 400 INVALID_OTP).")
  const unknown = { origin: inbox.origin, mailbox: "nobody@inventory-trial.invalid" }
  yield* postChecked({
    origin: inbox.origin,
    path: "/api/auth/email-otp/send-verification-otp",
    status: 200,
    challenge: true,
    body: { email: unknown.mailbox, type: "sign-in" },
    what: "A code request for an unknown address"
  })
  yield* redeemed({
    ...unknown,
    code: Redacted.make("000000"),
    status: 400,
    refusal: O.some("INVALID_OTP"),
    what: "A code for an unknown address"
  })
  yield* Console.log("An unknown address got the same answer, and its sign-in by code was refused: no account opened.")
})

/** Prove unverified sign-in/reset refusals, address verification once, reuse refusal, and unlocked sign-in. */
const verifyUnverifiedAddressFlow = Effect.fn("TrialEmailCode.verifyUnverifiedAddressFlow")(function* (input: {
  readonly origin: string
  readonly verifyAddress: string
}): Effect.fn.Return<Cookies.Cookies, CommandFailed, HttpClient.HttpClient | Resend.ResendOpContext> {
  const { origin, verifyAddress } = input
  const signInWindow = yield* inboxWindow
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/send-verification-otp",
    status: 200,
    challenge: true,
    body: { email: verifyAddress, type: "sign-in" },
    what: "Requesting a sign-in code for an unverified address"
  })
  yield* redeemed({
    origin,
    mailbox: verifyAddress,
    code: Redacted.make("000000"),
    status: 400,
    refusal: O.some("INVALID_OTP"),
    what: "Signing in by code while unverified"
  })
  yield* assertNoCodeDelivered({
    ...signInWindow,
    mailbox: verifyAddress,
    what: "Sign-in code request for an unverified address"
  })
  const resetWindow = yield* inboxWindow
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/request-password-reset",
    status: 200,
    body: { email: verifyAddress },
    what: "Requesting a reset code for an unverified address"
  })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/reset-password",
    status: 400,
    body: { email: verifyAddress, otp: "000000", password: cleanResetPassword },
    what: "Resetting password while unverified",
    refusal: "INVALID_OTP"
  })
  yield* assertNoCodeDelivered({
    ...resetWindow,
    mailbox: verifyAddress,
    what: "Password-reset request for an unverified address"
  })
  const verifyCode = yield* requested({ origin, mailbox: verifyAddress, type: "email-verification" })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/verify-email",
    status: 400,
    body: { email: verifyAddress, otp: wrongCodeOf(verifyCode) },
    what: "Verifying address with a wrong code",
    refusal: "INVALID_OTP"
  })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/verify-email",
    status: 200,
    body: { email: verifyAddress, otp: Redacted.value(verifyCode) },
    what: "Verifying the unverified member's address"
  })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/verify-email",
    status: 400,
    body: { email: verifyAddress, otp: Redacted.value(verifyCode) },
    what: "Reusing the address verification code",
    refusal: "INVALID_OTP"
  })
  const signInCode = yield* requested({ origin, mailbox: verifyAddress, type: "sign-in" })
  const verifyCookies = yield* redeemed({
    origin,
    mailbox: verifyAddress,
    code: signInCode,
    status: 200,
    refusal: O.none(),
    what: "Signing in after address verification"
  })
  yield* holds({
    ok: verifyCookies.pipe(Cookies.toRecord, R.keys, A.some(Str.endsWith("session_token"))),
    message: "Signing in after address verification set no session cookie."
  })
  yield* Console.log(
    "Verified address verification for unverified member (unverified sign-in/reset refused, wrong code refused, verification redeemed once, reuse refused, sign-in unlocked)."
  )
  return verifyCookies
})

/** Prove email change: missing/wrong current-address OTPs refused, new-address OTP redeemed once, reuse & in-use address refused. */
const verifyEmailChangeFlow = Effect.fn("TrialEmailCode.verifyEmailChangeFlow")(function* (input: {
  readonly origin: string
  readonly verifyAddress: string
  readonly changedAddress: string
  readonly verifyCookies: Cookies.Cookies
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient | Resend.ResendOpContext> {
  const { origin, verifyAddress, changedAddress, verifyCookies } = input
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/request-email-change",
    cookies: verifyCookies,
    status: 400,
    body: { newEmail: changedAddress },
    what: "Requesting an email change without the current-address code"
  })
  const currentCode = yield* requested({ origin, mailbox: verifyAddress, type: "email-verification" })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/request-email-change",
    cookies: verifyCookies,
    status: 400,
    body: { newEmail: changedAddress, otp: wrongCodeOf(currentCode) },
    what: "Requesting an email change with a wrong current-address code",
    refusal: "INVALID_OTP"
  })
  const changeWindow = yield* inboxWindow
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/request-email-change",
    cookies: verifyCookies,
    status: 200,
    body: { newEmail: changedAddress, otp: Redacted.value(currentCode) },
    what: "Requesting an email change to the labeled target"
  })
  const changeCode = yield* deliveredCode({ ...changeWindow, mailbox: changedAddress })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/change-email",
    cookies: verifyCookies,
    status: 400,
    body: { newEmail: changedAddress, otp: wrongCodeOf(changeCode) },
    what: "Completing email change with a wrong new-address code",
    refusal: "INVALID_OTP"
  })
  const changedResponse = yield* postChecked({
    origin,
    path: "/api/auth/email-otp/change-email",
    cookies: verifyCookies,
    status: 200,
    body: { newEmail: changedAddress, otp: Redacted.value(changeCode) },
    what: "Completing email change"
  })
  const changedCookies = kept({ held: verifyCookies, response: changedResponse })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/change-email",
    cookies: changedCookies,
    status: 400,
    body: { newEmail: changedAddress, otp: Redacted.value(changeCode) },
    what: "Reusing the email-change code"
  })
  const changedSession = yield* readSessionSnapshot({
    origin,
    cookies: changedCookies,
    what: "Reading session after email change"
  })
  yield* holds({
    ok: Redacted.value(changedSession.user.email) === changedAddress && changedSession.user.emailVerified,
    message: "Session did not record the changed verified address."
  })
  const inUseCurrentCode = yield* requested({ origin, mailbox: changedAddress, type: "email-verification" })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/request-email-change",
    cookies: changedCookies,
    status: 200,
    body: { newEmail: reviewer, otp: Redacted.value(inUseCurrentCode) },
    what: "Requesting an email change to an address already in use"
  })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/change-email",
    cookies: changedCookies,
    status: 400,
    body: { newEmail: reviewer, otp: "000000" },
    what: "Completing email change to an address already in use"
  })
  const preservedSession = yield* readSessionSnapshot({
    origin,
    cookies: changedCookies,
    what: "Reading session after in-use email change refusal"
  })
  yield* holds({
    ok: Redacted.value(preservedSession.user.email) === changedAddress,
    message: "In-use email change modified the session email address."
  })
  yield* Console.log(
    "Verified email change by code (missing and wrong current codes refused, new-address code redeemed once, reuse and in-use address refused)."
  )
})

/** Prove password reset by code: breached password refused, wrong code refused, reset succeeds, reuse refused, sign-in works. */
const verifyPasswordResetFlow = Effect.fn("TrialEmailCode.verifyPasswordResetFlow")(function* (
  inbox: Inbox
): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient | Resend.ResendOpContext> {
  const { origin, mailbox } = inbox
  const resetWindow = yield* inboxWindow
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/request-password-reset",
    status: 200,
    body: { email: mailbox },
    what: "A password-reset code request for Dana"
  })
  const resetCode = yield* deliveredCode({ ...resetWindow, mailbox })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/reset-password",
    status: 400,
    body: { email: mailbox, otp: Redacted.value(resetCode), password: breachedPassword },
    what: "A reset by code to a breached password",
    refusal: "PASSWORD_COMPROMISED"
  })
  yield* Console.log("The reset by code refused a breached password (HTTP 400 PASSWORD_COMPROMISED).")
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/reset-password",
    status: 400,
    body: { email: mailbox, otp: wrongCodeOf(resetCode), password: cleanResetPassword },
    what: "Resetting Dana's password with a wrong code",
    refusal: "INVALID_OTP"
  })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/reset-password",
    status: 200,
    body: { email: mailbox, otp: Redacted.value(resetCode), password: cleanResetPassword },
    what: "Resetting Dana's password by code"
  })
  yield* postChecked({
    origin,
    path: "/api/auth/email-otp/reset-password",
    status: 400,
    body: { email: mailbox, otp: Redacted.value(resetCode), password: secondResetPassword },
    what: "Reusing Dana's password-reset code",
    refusal: "INVALID_OTP"
  })
  yield* signIn({
    origin,
    email: mailbox,
    password: Redacted.make(cleanResetPassword),
    what: "Signing in as Dana with the reset password"
  })
  yield* Console.log(
    "Reset Dana's password by code (HTTP 200), refused code reuse (HTTP 400 INVALID_OTP), and signed in with the new password."
  )
})

/** Prove organization invitation delivery sends Prairie's name and invitation id through Resend. */
const verifyInvitationDelivery = Effect.fn("TrialEmailCode.verifyInvitationDelivery")(function* (input: {
  readonly origin: string
  readonly inviteAddress: string
}): Effect.fn.Return<void, CommandFailed | Config.ConfigError, HttpClient.HttpClient | Resend.ResendOpContext> {
  const reviewerPassword = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const reviewerCookies = yield* signInReviewerPrairie({ origin: input.origin, password: reviewerPassword })
  const inviteWindow = yield* inboxWindow
  const invitedResponse = yield* postChecked({
    origin: input.origin,
    path: "/api/auth/organization/invite-member",
    cookies: reviewerCookies,
    status: 200,
    body: { organizationId: prairieId, email: input.inviteAddress, role: "viewer" },
    what: "Inviting a Prairie member"
  })
  const invitation = yield* decoded({
    response: invitedResponse,
    schema: InvitationCreated,
    what: "Inviting a Prairie member"
  })
  const mailText = yield* deliveredMail({
    ...inviteWindow,
    mailbox: input.inviteAddress,
    subject: invitationSubject
  })
  yield* holds({
    ok: Str.includes(`You are invited to join Prairie on Inventory. The invitation id is ${invitation.id}.`)(mailText),
    message: "Delivered organization invitation email did not carry Prairie's name and invitation id."
  })
  yield* Console.log(
    "Delivered a Prairie organization invitation through Resend and verified its organization name and invitation id."
  )
})

const journey = Effect.fn("TrialEmailCode.journey")(
  function* (input: {
    readonly expiry: boolean
  }): Effect.fn.Return<void, CommandFailed | Config.ConfigError, HttpClient.HttpClient | Resend.ResendOpContext> {
    const origin = yield* trialOrigin
    const configured = yield* Config.schema(Email, "AUTH_INTEGRATION_MAILBOX")
    const mailbox = Redacted.value(configured)
    const verifyAddress = yield* requireLabeled({ mailbox, label: "verify" })
    const changedAddress = yield* requireLabeled({ mailbox, label: "changed" })
    const inviteAddress = yield* requireLabeled({ mailbox, label: "invite" })
    const inbox = { origin, mailbox }
    yield* verifySignInAndUnknown(inbox)
    const verifyCookies = yield* verifyUnverifiedAddressFlow({ origin, verifyAddress })
    yield* verifyEmailChangeFlow({ origin, verifyAddress, changedAddress, verifyCookies })
    yield* verifyPasswordResetFlow(inbox)
    yield* verifyInvitationDelivery({ origin, inviteAddress })
    if (!input.expiry) return
    const late = yield* requested({ ...inbox, type: "sign-in" })
    yield* Effect.sleep(pastLifetime)
    yield* redeemed({ ...inbox, code: late, status: 400, refusal: O.some("OTP_EXPIRED"), what: "An expired code" })
    yield* Console.log("A code redeemed after its five minutes was refused (HTTP 400 OTP_EXPIRED).")
  },
  Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" })
)

/** The full-access key this command alone is given; the Worker keeps its sending key. */
const readKey = Config.Redacted("RESEND_READ_API_KEY").pipe(
  Effect.map((apiKey) => Resend.fromApiKey({ apiKey })),
  Layer.unwrap
)

/**
 * Deliver, read, redeem and refuse sign-in, verification, email-change, reset and invitation mail on the deployed
 * integration stage.
 *
 * @category commands
 */
export const authTrialEmailCodeCommand = Command.make(
  "trial-email-code",
  {
    expiry: Flag.Boolean("expiry").pipe(
      Flag.withDefault(true),
      Flag.withDescription("Wait out one code's five minutes and check it is refused")
    )
  },
  journey
).pipe(
  Command.provide(Layer.merge(readKey, FetchHttpClient.layer)),
  Command.withDescription("Check step 7's email-code rows on the integration stage, reading mail back through Resend"),
  example({ does: "Delivers Dana's code through Resend, reads it back, and redeems and refuses it" })
)

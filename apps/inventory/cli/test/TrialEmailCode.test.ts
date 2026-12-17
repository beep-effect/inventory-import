/**
 * The hosted email-code check exercises sign-in codes, address verification, email change, password reset and the
 * closed organization invitation route against a stateful Resend + integration-stage twin and fails when any invariant
 * breaks.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { CommandFailed } from "../src/Cli.errors.ts"
import { authTrialEmailCodeCommand } from "../src/commands/Auth/AuthTrialEmailCode.command.ts"
import { ranAgainst } from "./support/folder.ts"
import { createMockFetch, decodeJsonBody } from "./support/trialSite.ts"

const host = "inventory-website-auth-integration.account.workers.dev"
const origin = `https://${host}`
const baseMailbox = "delivered@resend.dev"
const verifyMailbox = "delivered+verify@resend.dev"
const changedMailbox = "delivered+changed@resend.dev"
const inviteMailbox = "delivered+invite@resend.dev"
const reviewerEmail = "reviewer@inventory-trial.invalid"
const reviewerPassword = "reviewer-password-for-tests"
const readApiKey = "re_test_read"

const env = {
  AUTH_INTEGRATION_TURNSTILE_HOST: host,
  AUTH_INTEGRATION_MAILBOX: baseMailbox,
  AUTH_INTEGRATION_REVIEWER_PASSWORD: reviewerPassword,
  RESEND_READ_API_KEY: readApiKey
}

const LowercaseText = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

const fieldText = (input: {
  readonly record: R.ReadonlyRecord<string, unknown>
  readonly key: string
  readonly lower?: boolean
}): string => {
  const raw = input.record[input.key]
  if (!P.isString(raw)) return ""
  return input.lower === true ? O.getOrElse(LowercaseText.decodeOption(raw), () => "") : raw
}

const errorJson = (input: { readonly status: number; readonly code: string; readonly message: string }): Response =>
  Response.json({ code: input.code, message: input.message }, { status: input.status })

type MailRecord = {
  readonly id: string
  readonly message_id: string
  readonly to: ReadonlyArray<string>
  readonly from: string
  readonly created_at: string
  readonly subject: string
  readonly html: null
  readonly text: string
  readonly bcc: null
  readonly cc: null
  readonly reply_to: null
  readonly last_event: "delivered"
  readonly scheduled_at: null
}

type RouteContext = {
  readonly request: Request
  readonly parsed: URL
  readonly body: R.ReadonlyRecord<string, unknown>
}

const createStageTwin = (options?: {
  readonly invitationOpen?: boolean
  readonly skipEmailChangeSessionUpdate?: boolean
  readonly sendUnverifiedSignInCode?: boolean
  readonly sendUnverifiedResetCode?: boolean
}) => {
  const knownUsers: Record<string, boolean> = { [baseMailbox]: true, [reviewerEmail]: true }
  const verifiedUsers: Record<string, boolean> = { [baseMailbox]: true, [reviewerEmail]: true }
  const passwords: Record<string, string> = R.singleton(reviewerEmail, reviewerPassword)
  const otps: Record<string, { readonly code: string }> = R.empty<string, { readonly code: string }>()
  const leakSignIn = options?.sendUnverifiedSignInCode === true
  const mails: Array<MailRecord> = []
  let otpCounter = 100000
  let mailCounter = 0
  let verifyUserEmail = verifyMailbox
  let verifyUserSessionActive = false

  const emitMail = (input: { readonly to: string; readonly subject: string; readonly text: string }): void => {
    mailCounter += 1
    const id = `email_${mailCounter}`
    mails.unshift({
      id,
      message_id: `<msg_${mailCounter}@resend.dev>`,
      to: [input.to],
      from: "noreply@trial.inventory.test",
      created_at: "2026-12-11T12:00:00.000Z",
      subject: input.subject,
      html: null,
      text: input.text,
      bcc: null,
      cc: null,
      reply_to: null,
      last_event: "delivered",
      scheduled_at: null
    })
  }

  const issueCode = (input: { readonly key: string; readonly to: string; readonly subject: string }): void => {
    otpCounter += 1
    const code = String(otpCounter)
    otps[input.key] = { code }
    emitMail({
      to: input.to,
      subject: input.subject,
      text: `${input.subject} is ${code}. It expires in five minutes.`
    })
  }

  const handleResend = (ctx: RouteContext): Response => {
    expect(ctx.request.headers.get("authorization")).toBe(`Bearer ${readApiKey}`)
    if (ctx.parsed.pathname === "/emails") {
      return Response.json({ object: "list", has_more: false, data: mails })
    }
    const mailId = Str.replace("/emails/", "")(ctx.parsed.pathname)
    return O.match(
      A.findFirst(mails, (entry) => entry.id === mailId),
      {
        onNone: () => Response.json({ message: "Not found" }, { status: 404 }),
        onSome: (entry) => Response.json(entry)
      }
    )
  }

  const handleSendOtp = (ctx: RouteContext): Response => {
    const email = fieldText({ record: ctx.body, key: "email", lower: true })
    const type = fieldText({ record: ctx.body, key: "type" })
    const known = knownUsers[email] === true || email === verifyUserEmail
    const allowed: Record<string, boolean> = {
      "sign-in": verifiedUsers[email] === true || leakSignIn,
      "email-verification": true
    }
    if (known && allowed[type] === true) {
      issueCode({
        subject: type === "sign-in" ? "Your Inventory sign-in code" : "Your Inventory address verification code",
        key: `${type}:${email}`,
        to: email
      })
    }
    return Response.json({ success: true })
  }

  const handleSignInOtp = (ctx: RouteContext): Response => {
    const email = fieldText({ record: ctx.body, key: "email", lower: true })
    const otp = fieldText({ record: ctx.body, key: "otp" })
    const stored = otps[`sign-in:${email}`]
    if (verifiedUsers[email] !== true || stored === undefined || stored.code !== otp) {
      return errorJson({ status: 400, code: "INVALID_OTP", message: "Invalid OTP" })
    }
    delete otps[`sign-in:${email}`]
    const cookieName = email === verifyUserEmail ? "verify_session" : "dana_otp_session"
    if (email === verifyUserEmail) verifyUserSessionActive = true
    return Response.json(
      { user: { email } },
      { headers: R.singleton("set-cookie", `__Secure-inventory.session_token=${cookieName}; Path=/; HttpOnly; Secure`) }
    )
  }

  const handleVerifyEmail = (ctx: RouteContext): Response => {
    const email = fieldText({ record: ctx.body, key: "email", lower: true })
    const otp = fieldText({ record: ctx.body, key: "otp" })
    const stored = otps[`email-verification:${email}`]
    if (stored === undefined || stored.code !== otp) {
      return errorJson({ status: 400, code: "INVALID_OTP", message: "Invalid OTP" })
    }
    delete otps[`email-verification:${email}`]
    verifiedUsers[email] = true
    return Response.json({ status: true, token: null, user: { email, emailVerified: true } })
  }

  const handleRequestEmailChange = (ctx: RouteContext): Response => {
    const hasSession = O.fromNullishOr(ctx.request.headers.get("cookie")).pipe(O.exists(Str.includes("verify_session")))
    if (!verifyUserSessionActive || !hasSession) {
      return errorJson({ status: 401, code: "UNAUTHORIZED", message: "Unauthorized" })
    }
    const otp = fieldText({ record: ctx.body, key: "otp" })
    if (Str.isEmpty(otp)) {
      return errorJson({ status: 400, code: "OTP_REQUIRED", message: "OTP is required to verify current email" })
    }
    const stored = otps[`email-verification:${verifyUserEmail}`]
    if (stored === undefined || stored.code !== otp) {
      return errorJson({ status: 400, code: "INVALID_OTP", message: "Invalid OTP" })
    }
    delete otps[`email-verification:${verifyUserEmail}`]
    const newEmail = fieldText({ record: ctx.body, key: "newEmail", lower: true })
    if (knownUsers[newEmail] !== true) {
      issueCode({ subject: "Your Inventory email change code", key: `change-email:${newEmail}`, to: newEmail })
    }
    return Response.json({ success: true })
  }

  const handleChangeEmail = (ctx: RouteContext): Response => {
    const newEmail = fieldText({ record: ctx.body, key: "newEmail", lower: true })
    const otp = fieldText({ record: ctx.body, key: "otp" })
    const stored = otps[`change-email:${newEmail}`]
    if (stored === undefined || stored.code !== otp) {
      return errorJson({ status: 400, code: "INVALID_OTP", message: "Invalid OTP" })
    }
    delete otps[`change-email:${newEmail}`]
    if (options?.skipEmailChangeSessionUpdate !== true) {
      delete verifiedUsers[verifyUserEmail]
      verifyUserEmail = newEmail
      verifiedUsers[newEmail] = true
    }
    return Response.json({ success: true })
  }

  const handleGetSession = (): Response =>
    Response.json({
      user: {
        email: verifyUserEmail,
        emailVerified: verifiedUsers[verifyUserEmail] === true
      }
    })

  const handleRequestPasswordReset = (ctx: RouteContext): Response => {
    const email = fieldText({ record: ctx.body, key: "email", lower: true })
    if (verifiedUsers[email] === true || options?.sendUnverifiedResetCode === true) {
      issueCode({ subject: "Your Inventory password reset code", key: `forget-password:${email}`, to: email })
    }
    return Response.json({ success: true })
  }

  const handleResetPassword = (ctx: RouteContext): Response => {
    const email = fieldText({ record: ctx.body, key: "email", lower: true })
    const otp = fieldText({ record: ctx.body, key: "otp" })
    const password = fieldText({ record: ctx.body, key: "password" })
    const stored = otps[`forget-password:${email}`]
    if (verifiedUsers[email] !== true || stored === undefined) {
      return errorJson({ status: 400, code: "INVALID_OTP", message: "Invalid OTP" })
    }
    if (password === "password1234") {
      return errorJson({ status: 400, code: "PASSWORD_COMPROMISED", message: "Compromised password" })
    }
    if (stored.code !== otp) {
      return errorJson({ status: 400, code: "INVALID_OTP", message: "Invalid OTP" })
    }
    delete otps[`forget-password:${email}`]
    passwords[email] = password
    return Response.json({ success: true })
  }

  const handleSignInEmail = (ctx: RouteContext): Response => {
    const email = fieldText({ record: ctx.body, key: "email", lower: true })
    const password = fieldText({ record: ctx.body, key: "password" })
    if (passwords[email] !== password) {
      return errorJson({ status: 401, code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" })
    }
    return Response.json(
      { user: { email } },
      {
        headers: R.singleton(
          "set-cookie",
          `__Secure-inventory.session_token=${email}_session; Path=/; HttpOnly; Secure`
        )
      }
    )
  }

  const handleSetActive = (ctx: RouteContext): Response =>
    Response.json({ id: fieldText({ record: ctx.body, key: "organizationId" }) })

  // A stage that left Better Auth's invitation route open: it answers 200 and mails the invitation.
  const handleInviteMember = (ctx: RouteContext): Response => {
    const email = fieldText({ record: ctx.body, key: "email", lower: true })
    emitMail({
      to: email,
      subject: "Invitation to an Inventory organization",
      text: "You are invited to join Prairie on Inventory. The invitation id is inv_step7_1."
    })
    return Response.json({ id: "inv_step7_1", email, role: "viewer" })
  }

  const routes: R.ReadonlyRecord<string, (ctx: RouteContext) => Response> = {
    "/api/auth/email-otp/send-verification-otp": handleSendOtp,
    "/api/auth/sign-in/email-otp": handleSignInOtp,
    "/api/auth/email-otp/verify-email": handleVerifyEmail,
    "/api/auth/email-otp/request-email-change": handleRequestEmailChange,
    "/api/auth/email-otp/change-email": handleChangeEmail,
    "/api/auth/get-session": handleGetSession,
    "/api/auth/email-otp/request-password-reset": handleRequestPasswordReset,
    "/api/auth/email-otp/reset-password": handleResetPassword,
    "/api/auth/sign-in/email": handleSignInEmail,
    "/api/auth/organization/set-active": handleSetActive,
    ...(options?.invitationOpen === true ? { "/api/auth/organization/invite-member": handleInviteMember } : {})
  }

  const fetch = createMockFetch(({ input, init }) => {
    const request = new Request(input, init)
    const parsed = new URL(request.url)
    const body = decodeJsonBody(init?.body)
    const ctx: RouteContext = { request, parsed, body }
    if (parsed.origin === "https://api.resend.com") return handleResend(ctx)
    expect(request.headers.get("origin")).toBe(origin)
    return O.match(R.get(routes, parsed.pathname), {
      onNone: () => errorJson({ status: 404, code: "NOT_FOUND", message: `Unexpected path ${parsed.pathname}` }),
      onSome: (handler) => handler(ctx)
    })
  })

  return { fetch, mails }
}

it.effect(
  "step 7: proves sign-in, verification, email change, password reset and the closed invitation route without expiry wait",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const twin = createStageTwin()
    const ran = yield* ranAgainst({
      command: authTrialEmailCodeCommand,
      words: ["trial-email-code", "--no-expiry"],
      env,
      fetch: twin.fetch
    })
    assertSuccess(ran.result, undefined)
    expect(A.some(ran.out, Str.includes("OTP_EXPIRED"))).toBe(false)
    expect(A.some(ran.out, Str.includes("Verified address verification for unverified member"))).toBe(true)
    expect(A.some(ran.out, Str.includes("Verified email change by code"))).toBe(true)
    expect(A.some(ran.out, Str.includes("Reset Dana's password by code (HTTP 200)"))).toBe(true)
    expect(A.some(ran.out, Str.includes("Better Auth's invitation route answered 404"))).toBe(true)
    expect(A.some(twin.mails, (mail) => A.contains(mail.to, verifyMailbox))).toBe(true)
    expect(A.some(twin.mails, (mail) => A.contains(mail.to, changedMailbox))).toBe(true)
    expect(A.some(twin.mails, (mail) => A.contains(mail.to, inviteMailbox))).toBe(false)
  })
)

it.effect(
  "step 7: fails when session email does not change or Better Auth's invitation route is open",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const unrecordedChange = createStageTwin({ skipEmailChangeSessionUpdate: true })
    const failedChange = yield* ranAgainst({
      command: authTrialEmailCodeCommand,
      words: ["trial-email-code", "--no-expiry"],
      env,
      fetch: unrecordedChange.fetch
    })
    assertFailure(
      failedChange.result,
      CommandFailed.make({ message: "Session did not record the changed verified address." })
    )

    const badInvite = createStageTwin({ invitationOpen: true })
    const failedInvite = yield* ranAgainst({
      command: authTrialEmailCodeCommand,
      words: ["trial-email-code", "--no-expiry"],
      env,
      fetch: badInvite.fetch
    })
    assertFailure(
      failedInvite.result,
      CommandFailed.make({
        message: "Inviting a Prairie member through Better Auth's closed route did not return HTTP 404 (got HTTP 200)."
      })
    )
  })
)

it.effect(
  "step 7: fails when AUTH_INTEGRATION_MAILBOX is not a plain @resend.dev address",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const twin = createStageTwin()
    const ran = yield* ranAgainst({
      command: authTrialEmailCodeCommand,
      words: ["trial-email-code", "--no-expiry"],
      env: R.set(env, "AUTH_INTEGRATION_MAILBOX", "dana@example.test"),
      fetch: twin.fetch
    })
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "Step 7 requires a plain @resend.dev test mailbox in AUTH_INTEGRATION_MAILBOX." })
    )
  })
)

it.effect(
  "step 7: fails when a sign-in or password-reset code is sent to an unverified address",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const leakedSignIn = createStageTwin({ sendUnverifiedSignInCode: true })
    const failedSignIn = yield* ranAgainst({
      command: authTrialEmailCodeCommand,
      words: ["trial-email-code", "--no-expiry"],
      env,
      fetch: leakedSignIn.fetch
    })
    assertFailure(
      failedSignIn.result,
      CommandFailed.make({
        message: "Sign-in code request for an unverified address delivered a code mail to the unverified address."
      })
    )

    const leakedReset = createStageTwin({ sendUnverifiedResetCode: true })
    const failedReset = yield* ranAgainst({
      command: authTrialEmailCodeCommand,
      words: ["trial-email-code", "--no-expiry"],
      env,
      fetch: leakedReset.fetch
    })
    assertFailure(
      failedReset.result,
      CommandFailed.make({
        message: "Password-reset request for an unverified address delivered a code mail to the unverified address."
      })
    )
  })
)

/**
 * The Step 7 email-code check exercises sign-in codes, address verification, email change, password reset and
 * organization invitation delivery against a stateful Resend + integration-stage twin and fails when any invariant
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
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { vi } from "vitest"

import { withStatics } from "@beep/schema/SchemaUtils"

import { CommandFailed } from "../src/Cli.errors.ts"
import { authTrialEmailCodeCommand } from "../src/commands/Auth/AuthTrialEmailCode.command.ts"
import { ranAgainst } from "./support/folder.ts"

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

const BodyFields = S.fromJsonString(S.Record(S.String, S.Unknown)).pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

const readBodyFields = (body: unknown): Readonly<Record<string, unknown>> => {
  const raw = P.isString(body)
    ? O.some(body)
    : body instanceof Uint8Array || body instanceof ArrayBuffer
      ? O.some(new TextDecoder().decode(body))
      : O.none<string>()
  return raw.pipe(
    O.filter(Str.isNonEmpty),
    O.flatMap(BodyFields.decodeUnknownOption),
    O.match({ onNone: () => ({}), onSome: (record) => record })
  )
}

const fieldString = (record: Readonly<Record<string, unknown>>, key: string): string => {
  const value = record[key]
  return P.isString(value) ? value : ""
}

const okJson = (value: unknown, cookie?: string) =>
  new Response(JSON.stringify(value), {
    status: 200,
    headers: {
      "content-type": "application/json",
      ...(cookie === undefined
        ? {}
        : { "set-cookie": `__Secure-inventory.session_token=${cookie}; Path=/; HttpOnly; Secure` })
    }
  })

const errorJson = (status: number, code: string, message: string) => Response.json({ code, message }, { status })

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

const createStageTwin = (options?: {
  readonly badInvitationText?: boolean
  readonly skipEmailChangeSessionUpdate?: boolean
}) => {
  const knownUsers = new Set<string>([baseMailbox, reviewerEmail])
  const verifiedUsers = new Set<string>([baseMailbox, reviewerEmail])
  const passwords = new Map<string, string>([[reviewerEmail, reviewerPassword]])
  const otps = new Map<string, { readonly code: string; readonly nextEmail?: string }>()
  const mails: Array<MailRecord> = []
  let otpCounter = 100000
  let mailCounter = 0
  let verifyUserEmail = verifyMailbox
  let verifyUserSessionActive = false

  const emitMail = (to: string, subject: string, text: string) => {
    mailCounter += 1
    const id = `email_${mailCounter}`
    mails.unshift({
      id,
      message_id: `<msg_${mailCounter}@resend.dev>`,
      to: [to],
      from: "noreply@trial.inventory.test",
      created_at: "2026-12-11T12:00:00.000Z",
      subject,
      html: null,
      text,
      bcc: null,
      cc: null,
      reply_to: null,
      last_event: "delivered",
      scheduled_at: null
    })
  }

  const issueCode = (key: string, to: string, nextEmail?: string) => {
    otpCounter += 1
    const code = String(otpCounter)
    otps.set(key, nextEmail === undefined ? { code } : { code, nextEmail })
    emitMail(to, "Your Inventory sign-in code", `Your Inventory sign-in code is ${code}. It expires in five minutes.`)
  }

  const fetch = vi.fn<typeof globalThis.fetch>(async (url, init) => {
    const request = new Request(url, init)
    const parsed = new URL(request.url)

    if (parsed.origin === "https://api.resend.com") {
      expect(request.headers.get("authorization")).toBe(`Bearer ${readApiKey}`)
      if (parsed.pathname === "/emails") {
        return Response.json({ object: "list", has_more: false, data: mails })
      }
      const mailId = Str.replace("/emails/", "")(parsed.pathname)
      const matched = A.findFirst(mails, (entry) => entry.id === mailId)
      return O.match(matched, {
        onNone: () => Response.json({ message: "Not found" }, { status: 404 }),
        onSome: (entry) => Response.json(entry)
      })
    }

    expect(request.headers.get("origin")).toBe(origin)
    const body = readBodyFields(init?.body)

    if (parsed.pathname === "/api/auth/email-otp/send-verification-otp") {
      const email = Str.toLowerCase(fieldString(body, "email"))
      const type = fieldString(body, "type")
      const exists = knownUsers.has(email) || email === verifyUserEmail
      if (!exists) return okJson({ success: true })
      if (type === "sign-in") {
        if (verifiedUsers.has(email)) issueCode(`sign-in:${email}`, email)
        return okJson({ success: true })
      }
      if (type === "email-verification") {
        issueCode(`email-verification:${email}`, email)
        return okJson({ success: true })
      }
      return errorJson(400, "INVALID_OTP_TYPE", "Invalid OTP type")
    }

    if (parsed.pathname === "/api/auth/sign-in/email-otp") {
      const email = Str.toLowerCase(fieldString(body, "email"))
      const otp = fieldString(body, "otp")
      const stored = otps.get(`sign-in:${email}`)
      if (!verifiedUsers.has(email) || stored === undefined || stored.code !== otp) {
        return errorJson(400, "INVALID_OTP", "Invalid OTP")
      }
      otps.delete(`sign-in:${email}`)
      if (email === verifyUserEmail) {
        verifyUserSessionActive = true
        return okJson({ user: { email } }, "verify_session")
      }
      return okJson({ user: { email } }, "dana_otp_session")
    }

    if (parsed.pathname === "/api/auth/email-otp/verify-email") {
      const email = Str.toLowerCase(fieldString(body, "email"))
      const otp = fieldString(body, "otp")
      const stored = otps.get(`email-verification:${email}`)
      if (stored === undefined || stored.code !== otp) {
        return errorJson(400, "INVALID_OTP", "Invalid OTP")
      }
      otps.delete(`email-verification:${email}`)
      verifiedUsers.add(email)
      return okJson({ status: true, token: null, user: { email, emailVerified: true } })
    }

    if (parsed.pathname === "/api/auth/email-otp/request-email-change") {
      const hasVerifySession = O.fromNullishOr(request.headers.get("cookie")).pipe(
        O.exists(Str.includes("verify_session"))
      )
      if (!verifyUserSessionActive || !hasVerifySession) {
        return errorJson(401, "UNAUTHORIZED", "Unauthorized")
      }
      const newEmail = Str.toLowerCase(fieldString(body, "newEmail"))
      const otp = fieldString(body, "otp")
      if (Str.isEmpty(otp)) {
        return errorJson(400, "OTP_REQUIRED", "OTP is required to verify current email")
      }
      const currentStored = otps.get(`email-verification:${verifyUserEmail}`)
      if (currentStored === undefined || currentStored.code !== otp) {
        return errorJson(400, "INVALID_OTP", "Invalid OTP")
      }
      otps.delete(`email-verification:${verifyUserEmail}`)
      if (knownUsers.has(newEmail)) {
        return okJson({ success: true })
      }
      issueCode(`change-email:${newEmail}`, newEmail, newEmail)
      return okJson({ success: true })
    }

    if (parsed.pathname === "/api/auth/email-otp/change-email") {
      const newEmail = Str.toLowerCase(fieldString(body, "newEmail"))
      const otp = fieldString(body, "otp")
      const stored = otps.get(`change-email:${newEmail}`)
      if (stored === undefined || stored.code !== otp) {
        return errorJson(400, "INVALID_OTP", "Invalid OTP")
      }
      otps.delete(`change-email:${newEmail}`)
      if (options?.skipEmailChangeSessionUpdate !== true) {
        verifiedUsers.delete(verifyUserEmail)
        verifyUserEmail = newEmail
        verifiedUsers.add(newEmail)
      }
      return okJson({ success: true })
    }

    if (parsed.pathname === "/api/auth/get-session") {
      return okJson({
        user: {
          email: verifyUserEmail,
          emailVerified: verifiedUsers.has(verifyUserEmail)
        }
      })
    }

    if (parsed.pathname === "/api/auth/email-otp/request-password-reset") {
      const email = Str.toLowerCase(fieldString(body, "email"))
      if (verifiedUsers.has(email)) issueCode(`forget-password:${email}`, email)
      return okJson({ success: true })
    }

    if (parsed.pathname === "/api/auth/email-otp/reset-password") {
      const email = Str.toLowerCase(fieldString(body, "email"))
      const otp = fieldString(body, "otp")
      const password = fieldString(body, "password")
      const stored = otps.get(`forget-password:${email}`)
      if (!verifiedUsers.has(email) || stored === undefined) {
        return errorJson(400, "INVALID_OTP", "Invalid OTP")
      }
      if (password === "password1234") {
        return errorJson(400, "PASSWORD_COMPROMISED", "Compromised password")
      }
      if (stored.code !== otp) {
        return errorJson(400, "INVALID_OTP", "Invalid OTP")
      }
      otps.delete(`forget-password:${email}`)
      passwords.set(email, password)
      return okJson({ success: true })
    }

    if (parsed.pathname === "/api/auth/sign-in/email") {
      const email = Str.toLowerCase(fieldString(body, "email"))
      const password = fieldString(body, "password")
      if (passwords.get(email) !== password) {
        return errorJson(401, "INVALID_EMAIL_OR_PASSWORD", "Invalid email or password")
      }
      return okJson({ user: { email } }, `${email}_session`)
    }

    if (parsed.pathname === "/api/auth/organization/set-active") {
      return okJson({ id: fieldString(body, "organizationId") })
    }

    if (parsed.pathname === "/api/auth/organization/invite-member") {
      const email = Str.toLowerCase(fieldString(body, "email"))
      const invitationId = "inv_step7_1"
      const displayedId = options?.badInvitationText === true ? "inv_wrong" : invitationId
      emitMail(
        email,
        "Invitation to an Inventory organization",
        `You are invited to join Prairie on Inventory. The invitation id is ${displayedId}.`
      )
      return okJson({ id: invitationId, email, role: "viewer" })
    }

    return errorJson(404, "NOT_FOUND", `Unexpected path ${parsed.pathname}`)
  })

  return { fetch, mails }
}

it.effect(
  "step 7: proves sign-in, verification, email change, password reset and invitation delivery without expiry wait",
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
    expect(A.some(ran.out, Str.includes("Delivered a Prairie organization invitation through Resend"))).toBe(true)
    expect(A.some(twin.mails, (mail) => A.contains(mail.to, verifyMailbox))).toBe(true)
    expect(A.some(twin.mails, (mail) => A.contains(mail.to, changedMailbox))).toBe(true)
    expect(A.some(twin.mails, (mail) => A.contains(mail.to, inviteMailbox))).toBe(true)
  })
)

it.effect(
  "step 7: fails when session email does not change or invitation mail lacks the invitation id",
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

    const badInvite = createStageTwin({ badInvitationText: true })
    const failedInvite = yield* ranAgainst({
      command: authTrialEmailCodeCommand,
      words: ["trial-email-code", "--no-expiry"],
      env,
      fetch: badInvite.fetch
    })
    assertFailure(
      failedInvite.result,
      CommandFailed.make({
        message: "Delivered organization invitation email did not carry Prairie's name and invitation id."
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
      env: { ...env, AUTH_INTEGRATION_MAILBOX: "dana@example.test" },
      fetch: twin.fetch
    })
    assertFailure(
      ran.result,
      CommandFailed.make({ message: "Step 7 requires a plain @resend.dev test mailbox in AUTH_INTEGRATION_MAILBOX." })
    )
  })
)

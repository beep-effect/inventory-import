/**
 * On the deployed integration stage: Dana's sign-in code goes out through the stage's Resend sender to
 * `delivered@resend.dev`, a Resend test recipient, and is read back through Resend's API (`GET /emails/{id}`) with
 * a read key only this command's step holds (`RESEND_READ_API_KEY`): Resend refuses reading mail with the stage's
 * sending-only key. The command redeems it once, refuses it a second time, refuses an expired one and a code for an
 * unknown address, and checks Have I Been Pwned on the reset by code.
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
import * as Redacted from "effect/Redacted"
import * as Schedule from "effect/Schedule"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import * as Resend from "@distilled.cloud/resend"

import { Email } from "@beep/schema/Email"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { failed, holds, refusalOf, send, trialOrigin } from "./TrialSite.task.ts"

const codeSubject = "Your Inventory sign-in code"
const codeInText = /sign-in code is (\d{6})\./
/** One more than the stage's five-minute code lifetime. */
const pastLifetime = Duration.sum(Duration.minutes(5), Duration.seconds(15))
/** Twelve characters, the stage's minimum, so the length check passes and Have I Been Pwned decides: a breached one. */
const breachedPassword = "password1234"

/** The code purposes Better Auth's email-code plugin sends. */
// literal-case: Better Auth's email-code `type` values, spelled as its plugin sends them
const Purpose = LiteralKit(["sign-in", "forget-password"]).pipe(
  $I.annotate("Purpose", { description: "A code purpose Better Auth's email-code plugin sends" })
)
type Purpose = typeof Purpose.Type

type Inbox = {
  readonly origin: string
  readonly mailbox: string
}

const unread = () => failed("Resend could not read the stage's sent mail with the read key (RESEND_READ_API_KEY).")

/** The ids of the mail Resend lists now: a later lookup takes only a message that is not among them. */
const listedIds = Resend.listEmails({ limit: 20 }).pipe(
  Effect.mapBoth({
    onFailure: unread,
    onSuccess: ({ data }) => HashSet.fromIterable(A.map(data, (mail) => mail.id))
  })
)

/**
 * The newest code mail to the mailbox sent at or after `since` and not listed before the request, read through
 * Resend: its list names the message, `GET /emails/{id}` gives its text. Every code mail has the same subject, so the
 * ids listed before the request keep an earlier code from being taken for this one. Resend lists a sent message a
 * few seconds after it accepts it.
 */
const deliveredCode = Effect.fn("TrialEmailCode.deliveredCode")(function* (input: {
  readonly mailbox: string
  readonly since: DateTime.Utc
  readonly before: HashSet.HashSet<string>
}): Effect.fn.Return<Redacted.Redacted<string>, CommandFailed, Resend.ResendOpContext> {
  const newest = Resend.listEmails({ limit: 20 }).pipe(
    Effect.mapError(unread),
    Effect.flatMap(({ data }) =>
      A.findFirst(
        data,
        (mail) =>
          !HashSet.has(input.before, mail.id) &&
          A.contains(mail.to, input.mailbox) &&
          mail.subject === codeSubject &&
          O.exists(DateTime.make(mail.created_at), DateTime.isGreaterThanOrEqualTo(input.since))
      ).pipe(
        Effect.fromOption,
        Effect.mapError(() => failed("Resend lists no code mail sent to the mailbox since the request."))
      )
    ),
    Effect.retry({ times: 8, schedule: Schedule.spaced("5 seconds") })
  )
  const listed = yield* newest
  const mail = yield* Resend.getEmail({ email_id: listed.id }).pipe(Effect.mapError(unread))
  const code = O.fromNullishOr(mail.text).pipe(
    O.flatMap(Str.match(codeInText)),
    O.flatMap((match) => O.fromUndefinedOr(match[1]))
  )
  if (O.isNone(code)) return yield* failed("The delivered mail carries no six-digit code.")
  return Redacted.make(code.value)
})

/** Ask the stage for a code and read it from the mail Resend sent. */
const requested = Effect.fn("TrialEmailCode.requested")(function* (
  input: Inbox & { readonly type: Purpose }
): Effect.fn.Return<Redacted.Redacted<string>, CommandFailed, HttpClient.HttpClient | Resend.ResendOpContext> {
  const since = yield* DateTime.now.pipe(Effect.map(DateTime.subtract({ seconds: 5 })))
  const before = yield* listedIds
  yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/email-otp/send-verification-otp",
    status: 200,
    challenge: true,
    body: { email: input.mailbox, type: input.type },
    what: `A ${input.type} code request`
  })
  return yield* deliveredCode({ mailbox: input.mailbox, since, before })
})

/** Sign in with `code` and expect `status`; a refusal must carry `refusal`. */
const redeemed = Effect.fn("TrialEmailCode.redeemed")(function* (
  input: Inbox & {
    readonly code: Redacted.Redacted<string>
    readonly status: number
    readonly refusal: O.Option<string>
    readonly what: string
  }
): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/sign-in/email-otp",
    status: input.status,
    challenge: true,
    body: { email: input.mailbox, otp: Redacted.value(input.code) },
    what: input.what
  })
  if (O.isNone(input.refusal)) return
  const refusal = yield* refusalOf({ response, what: input.what })
  yield* holds({ ok: refusal.code === input.refusal.value, message: `${input.what} was not refused as expected.` })
})

const journey = Effect.fn("TrialEmailCode.journey")(
  function* (input: {
    readonly expiry: boolean
  }): Effect.fn.Return<void, CommandFailed | Config.ConfigError, HttpClient.HttpClient | Resend.ResendOpContext> {
    const origin = yield* trialOrigin
    const configured = yield* Config.schema(Email, "AUTH_INTEGRATION_MAILBOX")
    const mailbox = Redacted.value(configured)
    const inbox = { origin, mailbox }
    const code = yield* requested({ ...inbox, type: "sign-in" })
    yield* Console.log("Resend delivered Dana's sign-in code to the mailbox and returned its text.")
    yield* redeemed({ ...inbox, code, status: 200, refusal: O.none(), what: "Redeeming the code" })
    yield* redeemed({ ...inbox, code, status: 400, refusal: O.some("INVALID_OTP"), what: "Redeeming the code again" })
    yield* Console.log("Redeemed the code once (HTTP 200); the second use was refused (HTTP 400 INVALID_OTP).")
    const unknown = { origin, mailbox: "nobody@inventory-trial.invalid" }
    yield* send({
      origin,
      method: "POST",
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
    yield* Console.log(
      "An unknown address got the same answer, and its sign-in by code was refused: no account opened."
    )
    const reset = yield* requested({ ...inbox, type: "forget-password" })
    const breached = yield* send({
      origin,
      method: "POST",
      path: "/api/auth/email-otp/reset-password",
      status: 400,
      body: { email: mailbox, otp: Redacted.value(reset), password: breachedPassword },
      what: "A reset by code to a breached password"
    })
    const pwned = yield* refusalOf({ response: breached, what: "A reset by code to a breached password" })
    yield* holds({ ok: pwned.code === "PASSWORD_COMPROMISED", message: "The reset accepted a breached password." })
    yield* Console.log("The reset by code refused a breached password (HTTP 400 PASSWORD_COMPROMISED).")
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
 * Deliver, read, redeem and refuse sign-in codes on the deployed integration stage.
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

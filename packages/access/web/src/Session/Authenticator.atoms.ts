/**
 * Browser requests for authenticator setup and sign-in. Setup material lives only in the open settings dialog.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Atom from "effect/reactivity/Atom"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { perKey } from "@beep/browser/PerKey"

import { request } from "@inventory/client/Http.browser"
import { UserId } from "@inventory/kernel/Ids"

import { takeChallenge } from "../SignIn/Turnstile.browser.ts"

const refused = () => BetterAuthRefused.make({ status: O.none(), sentence: O.none() })
const settings = S.decodeUnknownEffect(
  S.Struct({
    enabled: S.Boolean,
    hasPassword: S.Boolean,
    email: S.String.pipe(S.RedactedFromValue)
  })
)
const material = S.decodeUnknownEffect(
  S.Struct({
    totpURI: S.String.pipe(S.RedactedFromValue),
    backupCodes: S.NonEmptyArray(S.String.pipe(S.RedactedFromValue))
  })
)
const json = Effect.fnUntraced(function* (input: {
  readonly path: string
  readonly init: RequestInit
}): Effect.fn.Return<unknown, BetterAuthRefused> {
  const response = yield* request("/api/auth/" + input.path, {
    ...input.init,
    credentials: "same-origin",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "same-origin"
  }).pipe(Effect.mapError(refused))
  if (!response.ok) return yield* refused()
  return yield* Effect.tryPromise({ try: () => response.text(), catch: refused }).pipe(
    Effect.flatMap(S.decodeUnknownEffect(S.fromJsonString(S.Unknown))),
    Effect.mapError(refused)
  )
})

const post = (input: {
  readonly path: string
  readonly fields: Record<string, string | boolean>
  readonly headers?: Readonly<Record<string, string>>
}) =>
  S.encodeEffect(S.fromJsonString(S.Record(S.String, S.Union([S.String, S.Boolean]))))(input.fields).pipe(
    Effect.mapError(refused),
    Effect.flatMap((body) =>
      json({
        path: input.path,
        init: { method: "POST", headers: { "content-type": "application/json", ...input.headers }, body }
      })
    )
  )

const enrollmentCode = (input: { readonly path: string; readonly fields: Record<string, string | boolean> }) =>
  takeChallenge.pipe(
    Effect.flatMap((token) =>
      post({
        ...input,
        headers: {
          "x-inventory-authenticator": "enroll",
          ...O.match(token, {
            onNone: () => ({}),
            onSome: (response) => ({ "x-captcha-response": Redacted.value(response) })
          })
        }
      })
    )
  )

const recoveryEntries = S.Array(
  S.Struct({
    actorId: UserId,
    actorName: S.NonEmptyString,
    createdAt: S.DateTimeUtcFromString
  })
)
const readActivity = S.decodeUnknownEffect(S.Struct({ entries: recoveryEntries, canReview: S.Boolean }))
const readAccount = S.decodeUnknownEffect(
  S.Struct({
    id: UserId,
    name: S.NonEmptyString,
    email: S.String.pipe(S.RedactedFromValue),
    factorId: S.OptionFromNullOr(S.NonEmptyString)
  })
)

/**
 * The current member's private recovery history, fetched anew each time account settings open.
 *
 * @category constants
 */
export const recoveryHistory = Atom.make(
  json({ path: "account-recovery/activity", init: { method: "GET" } }).pipe(Effect.flatMap(readActivity))
)

/**
 * Review one exact address before confirming recovery against the returned stable account ID.
 *
 * @category constants
 */
export const operatorReview = Atom.fn((email: Redacted.Redacted<string>) =>
  post({ path: "account-recovery/review", fields: { email: Redacted.value(email) } }).pipe(Effect.flatMap(readAccount))
)

/**
 * The address an operator types to review another member's account.
 *
 * @category constants
 */
export const reviewAddress = Atom.make("")

/**
 * Whether the operator ticked that they verified the reviewed member's identity.
 *
 * @category constants
 */
export const recoveryVerified = Atom.make(false)

/**
 * Bind one operator confirmation and its retries to the reviewed member. The operation is drawn anew each time the
 * member is reviewed, and kept while that review is open.
 *
 * @category constants
 */
export const reviewedRecoveryOf = perKey((target: UserId) => {
  const operation = Atom.make(() => SecureRandom.uuidV4Unsafe())
  const activity = Atom.make(
    json({ path: "account-recovery/activity?target=" + encodeURIComponent(target), init: { method: "GET" } }).pipe(
      Effect.flatMap(readActivity)
    )
  )
  return {
    activity,
    reset: Atom.fn((confirmation: { readonly identityVerified: boolean; readonly factorId: string }, get) =>
      post({
        path: "account-recovery/reset",
        fields: { target, operationId: get.get(operation), ...confirmation }
      }).pipe(
        Effect.flatMap(S.decodeUnknownEffect(S.Struct({ status: S.Literal(true) }))),
        Effect.tap(() => Effect.sync(() => get.refresh(activity))),
        Effect.asVoid
      )
    )
  }
})

/**
 * Whether the account menu has opened authenticator settings.
 *
 * @category constants
 */
export const authenticatorOpen = Atom.make(false)

/**
 * The settings and pending requests of this member's dialog. Each opening fetches the settings anew, and closing the
 * dialog lets go of the setup material.
 *
 * @category constants
 */
export const enrollment = {
  status: Atom.make(json({ path: "authenticator/settings", init: { method: "GET" } }).pipe(Effect.flatMap(settings))),
  send: Atom.fn((email: Redacted.Redacted<string>) =>
    enrollmentCode({
      path: "email-otp/send-verification-otp",
      fields: { email: Redacted.value(email), type: "sign-in" }
    }).pipe(Effect.asVoid)
  ),
  byPassword: Atom.fn((password: Redacted.Redacted<string>) =>
    post({ path: "two-factor/enable", fields: { password: Redacted.value(password) } }).pipe(Effect.flatMap(material))
  ),
  byEmail: Atom.fn((input: { readonly email: Redacted.Redacted<string>; readonly code: Redacted.Redacted<string> }) =>
    enrollmentCode({
      path: "sign-in/email-otp",
      fields: { email: Redacted.value(input.email), otp: Redacted.value(input.code) }
    }).pipe(Effect.andThen(post({ path: "two-factor/enable", fields: {} })), Effect.flatMap(material))
  ),
  activate: Atom.fn((code: Redacted.Redacted<string>) =>
    post({ path: "two-factor/verify-totp", fields: { code: Redacted.value(code) } }).pipe(Effect.asVoid)
  )
}

/**
 * Whether the second sign-in step takes a recovery code instead of the authenticator's code.
 *
 * @category constants
 */
export const recoveryCodeChosen = Atom.make(false)

/**
 * Whether the member asked this browser to be trusted for later sign-ins.
 *
 * @category constants
 */
export const browserTrusted = Atom.make(false)

/**
 * Verify the outstanding browser sign-in and reopen the same Inventory site with its session cookie.
 *
 * @category constants
 */
export const secondFactor = Atom.fn(
  (input: { readonly recovery: boolean; readonly trustBrowser: boolean; readonly code: Redacted.Redacted<string> }) =>
    post({
      path: input.recovery ? "two-factor/verify-backup-code" : "two-factor/verify-totp",
      fields: { code: Redacted.value(input.code), trustDevice: !input.recovery && input.trustBrowser }
    }).pipe(
      Effect.tap(() => Effect.sync(() => window.location.replace("/"))),
      Effect.asVoid
    )
)

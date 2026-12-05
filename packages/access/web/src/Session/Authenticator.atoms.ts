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
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { request } from "@inventory/client/Http.browser"
import { UserId } from "@inventory/kernel/Ids"

import { takeChallenge } from "../SignIn/Turnstile.browser.ts"
import { $I } from "../internal/identity.ts"

class AuthenticatorSettings extends S.Opaque<AuthenticatorSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    enabled: S.Boolean,
    hasPassword: S.Boolean,
    email: S.String.pipe(S.RedactedFromValue)
  }).pipe($I.annotate("AuthenticatorSettings", { description: "The status of the signed-in account’s authenticator" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class AuthenticatorMaterial extends S.Opaque<AuthenticatorMaterial, { readonly brand: unique symbol }>()(
  S.Struct({
    totpURI: S.String.pipe(S.RedactedFromValue),
    backupCodes: S.NonEmptyArray(S.String.pipe(S.RedactedFromValue))
  }).pipe(
    $I.annotate("AuthenticatorMaterial", {
      description: "The secret and recovery codes issued during authenticator enrollment"
    })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

const AuthenticatorFields = S.Record(S.String, S.Union([S.String, S.Boolean])).pipe(
  withStatics((schema) => ({
    FromJson: S.fromJsonString(schema).pipe(withStatics((wire) => ({ encodeEffect: S.encodeEffect(wire) })))
  }))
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
  }).pipe(Effect.mapError(BetterAuthRefused.unanswered))
  if (!response.ok) return yield* BetterAuthRefused.unanswered()
  return yield* Effect.tryPromise({ try: () => response.text(), catch: BetterAuthRefused.unanswered }).pipe(
    Effect.flatMap(UnknownValue.FromJson.decodeEffect),
    Effect.mapError(BetterAuthRefused.unanswered)
  )
})

const post = (input: {
  readonly path: string
  readonly fields: Record<string, string | boolean>
  readonly headers?: Readonly<Record<string, string>>
}) =>
  AuthenticatorFields.FromJson.encodeEffect(input.fields).pipe(
    Effect.mapError(BetterAuthRefused.unanswered),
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

class RecoveryActivity extends S.Opaque<RecoveryActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    entries: S.Array(
      S.Struct({
        actorId: UserId,
        actorName: S.NonEmptyString,
        createdAt: S.DateTimeUtcFromString
      })
    ),
    canReview: S.Boolean
  }).pipe($I.annotate("RecoveryActivity", { description: "The account recoveries a member may read, newest first" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class ReviewedAccount extends S.Opaque<ReviewedAccount, { readonly brand: unique symbol }>()(
  S.Struct({
    id: UserId,
    name: S.NonEmptyString,
    email: S.String.pipe(S.RedactedFromValue),
    factorId: S.OptionFromNullOr(S.NonEmptyString)
  }).pipe($I.annotate("ReviewedAccount", { description: "The account an operator reviewed before recovering it" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class RecoveryReset extends S.Opaque<RecoveryReset, { readonly brand: unique symbol }>()(
  S.Struct({ status: S.Literal(true) }).pipe(
    $I.annotate("RecoveryReset", { description: "The server's confirmation that a recovery reset was applied" })
  )
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/**
 * Load the current member's private recovery history for this opening of account settings.
 *
 * @category constructors
 */
export const recoveryHistory = () =>
  Atom.make(
    json({ path: "account-recovery/activity", init: { method: "GET" } }).pipe(
      Effect.flatMap(RecoveryActivity.decodeUnknownEffect)
    )
  )

/**
 * Review one exact address before confirming recovery against the returned stable account ID.
 *
 * @category constructors
 */
export const operatorReview = () =>
  Atom.fn((email: Redacted.Redacted<string>) =>
    post({ path: "account-recovery/review", fields: { email: Redacted.value(email) } }).pipe(
      Effect.flatMap(ReviewedAccount.decodeUnknownEffect)
    )
  )

/**
 * Bind one operator confirmation and its retries to the reviewed member.
 *
 * @category constructors
 */
export const reviewedRecovery = (target: UserId) => {
  const operationId = SecureRandom.uuidV4Unsafe()
  const activity = Atom.make(
    json({ path: "account-recovery/activity?target=" + encodeURIComponent(target), init: { method: "GET" } }).pipe(
      Effect.flatMap(RecoveryActivity.decodeUnknownEffect)
    )
  )
  return {
    activity,
    reset: Atom.fn((confirmation: { readonly identityVerified: boolean; readonly factorId: string }, get) =>
      post({ path: "account-recovery/reset", fields: { target, operationId, ...confirmation } }).pipe(
        Effect.flatMap(RecoveryReset.decodeUnknownEffect),
        Effect.tap(() => Effect.sync(() => get.refresh(activity))),
        Effect.asVoid
      )
    )
  }
}

/**
 * Whether the account menu has opened authenticator settings.
 *
 * @category constants
 */
export const authenticatorOpen = Atom.make(false)

/**
 * Create the settings and pending requests for one opening of this member's dialog.
 *
 * @category constructors
 */
export const enrollmentActions = () => ({
  status: Atom.make(
    json({ path: "authenticator/settings", init: { method: "GET" } }).pipe(
      Effect.flatMap(AuthenticatorSettings.decodeUnknownEffect)
    )
  ),
  send: Atom.fn((email: Redacted.Redacted<string>) =>
    enrollmentCode({
      path: "email-otp/send-verification-otp",
      fields: { email: Redacted.value(email), type: "sign-in" }
    }).pipe(Effect.asVoid)
  ),
  byPassword: Atom.fn((password: Redacted.Redacted<string>) =>
    post({ path: "two-factor/enable", fields: { password: Redacted.value(password) } }).pipe(
      Effect.flatMap(AuthenticatorMaterial.decodeUnknownEffect)
    )
  ),
  byEmail: Atom.fn((input: { readonly email: Redacted.Redacted<string>; readonly code: Redacted.Redacted<string> }) =>
    enrollmentCode({
      path: "sign-in/email-otp",
      fields: { email: Redacted.value(input.email), otp: Redacted.value(input.code) }
    }).pipe(
      Effect.andThen(post({ path: "two-factor/enable", fields: {} })),
      Effect.flatMap(AuthenticatorMaterial.decodeUnknownEffect)
    )
  ),
  activate: Atom.fn((code: Redacted.Redacted<string>) =>
    post({ path: "two-factor/verify-totp", fields: { code: Redacted.value(code) } }).pipe(Effect.asVoid)
  )
})

/**
 * Verify the outstanding browser sign-in and reopen the same Inventory site with its session cookie.
 *
 * @category constructors
 */
export const secondFactorAction = () =>
  Atom.fn(
    (input: { readonly recovery: boolean; readonly trustBrowser: boolean; readonly code: Redacted.Redacted<string> }) =>
      post({
        path: input.recovery ? "two-factor/verify-backup-code" : "two-factor/verify-totp",
        fields: { code: Redacted.value(input.code), trustDevice: !input.recovery && input.trustBrowser }
      }).pipe(
        Effect.tap(() => Effect.sync(() => window.location.replace("/"))),
        Effect.asVoid
      )
  )

/**
 * Browser requests for authenticator setup and sign-in. Setup material lives only in the open settings dialog.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Atom from "effect/reactivity/Atom"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { withStatics } from "@beep/schema/SchemaUtils"

import { request } from "@inventory/client/Http.browser"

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
  return yield* Effect.tryPromise({
    try: () => response.json() as Promise<unknown>,
    catch: BetterAuthRefused.unanswered
  })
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

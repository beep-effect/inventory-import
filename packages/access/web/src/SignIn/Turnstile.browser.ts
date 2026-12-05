/**
 * Take the current browser challenge response once, and start a new challenge for the next protected request.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

/**
 * The token for the current form submission. Sites without a widget continue without a challenge header.
 *
 * @category programs
 */
export const takeChallenge = Effect.suspend(() => {
  const frame = globalThis.document?.querySelector<HTMLIFrameElement>("iframe[data-sign-in-verification]")
  if (!frame) return Effect.succeed(undefined)
  const field = frame.contentDocument?.querySelector<HTMLInputElement>('input[name="cf-turnstile-response"]')
  if (!field?.value)
    return Effect.fail(
      BetterAuthRefused.make({
        status: O.none(),
        code: O.some("MISSING_RESPONSE"),
        sentence: O.none()
      })
    )
  const token = Redacted.make(field.value)
  field.value = ""
  frame.contentWindow?.location.reload()
  return Effect.succeed(token)
})

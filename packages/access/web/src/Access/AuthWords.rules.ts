/**
 * The person's sentence for a Better Auth refusal, by its code: every one is the app's own, never Better Auth's text,
 * which is the provider's and may change or be blank (decision "every failure in the app's words and a missing chunk
 * offers Reload", 2026-12-01). The one thing a reader must not break: each sentence says what to do next, and a code
 * this file does not know is said by the step that did not happen, never shown as it came.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as R from "effect/Record"

import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { byCode, signInAsRefused, signUpClosed, tooManyAttempts } from "./AuthWords.data.ts"
import { AuthStep } from "./values/AuthStep.value.ts"

/** Said, by the step asked, of a refusal with no code the app knows. */
const notDone = AuthStep.match({
  SignIn: () => "You were not signed in. Try again.",
  SignInAs: () => signInAsRefused,
  SignUp: () => "The account was not made. Try again.",
  SignOut: () => "You were not signed out. Try again.",
  CreateOrganization: () => "The organization was not made. Try again.",
  Switch: () => "The organization was not opened. Try again."
})

/**
 * The person's sentence for a Better Auth refusal: too many attempts first, then a test account the menu could not
 * sign in as, then the sentence for its code, then a session that ended (outside the sign-in page), a closed sign-up, no answer at all, and last what did not happen.
 *
 * **Example** (Explaining a rejected sign-in in the app’s words)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
 * import { authSentence } from "./AuthWords.rules.ts"
 *
 * const refused = BetterAuthRefused.make({
 *   status: O.some(401), code: O.some("INVALID_EMAIL_OR_PASSWORD"), sentence: O.none()
 * })
 * authSentence({ refused, step: "SignIn" }) // => "The email or password is wrong. Check both, then sign in again."
 * ```
 *
 * @category formatting
 */
export const authSentence = ({
  refused,
  step
}: {
  readonly refused: BetterAuthRefused
  readonly step: AuthStep
}): string => {
  if (O.contains(refused.status, 429)) return tooManyAttempts
  // A test account the menu could not sign in as has its own sentence, whatever the code: the person typed nothing to
  // check. With no answer at all, the connection is what to check.
  if (AuthStep.is.SignInAs(step) && O.isSome(refused.status)) return signInAsRefused
  // A code the app has a sentence for; no code, or one it does not know, is said by the status, then by the step.
  const known = O.flatMap(refused.code, (code) => R.get(byCode, code))
  if (O.isSome(known)) return known.value
  if (O.contains(refused.status, 401) && !AuthStep.is.SignIn(step) && !AuthStep.is.SignUp(step)) {
    return "You are no longer signed in. Reload the page and sign in again."
  }
  if (O.contains(refused.status, 403) && AuthStep.is.SignUp(step)) return signUpClosed
  if (O.isNone(refused.status)) return "The server could not be reached. Check the connection and try again."
  return notDone(step)
}

/**
 * Maps a {@link BetterAuthRefused} to the app's own wording and gives the person a next step.
 * Status 429 always selects the rate-limit message. Even with an unknown code, the status can indicate
 * an expired session or closed sign-up. If no more specific message applies, a missing status points to
 * a connection problem. Otherwise the message names the failed {@link AuthStep}.
 *
 * **Details**
 *
 * decision: 2026-12-01-every-failure-in-the-app-s-words-and-a-missing-chunk-offers-reload
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as R from "effect/Record"

import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import * as English from "@beep/locale/English"
import type { WordsShape } from "@beep/locale/Words"

import { signInBook } from "../SignIn/SignInWords.catalog.ts"
import { socialSignInProblemBook } from "../SignIn/SocialSignIn.catalog.ts"
import {
  addressTaken,
  byCode,
  credentialProblems,
  signInAsRefused,
  signUpClosed,
  tooManyAttempts
} from "./AuthWords.data.ts"
import { AuthStep } from "./values/AuthStep.value.ts"

/** Said, by the step asked, of a refusal with no code the app knows. */
const notDone = AuthStep.match({
  SignIn: () => "You were not signed in. Try again.",
  SignInAs: () => signInAsRefused,
  SignUp: () => "The account was not made. Try again.",
  SignOut: () => "You were not signed out. Try again.",
  CreateOrganization: () => "The organization was not made. Try again.",
  Switch: () => "The organization was not opened. Try again.",
  VerifyEmail: () => "The address was not verified. Try again.",
  ResetPassword: () => "The password was not reset. Try again.",
  ChangeEmail: () => "The address was not changed. Try again."
})

/**
 * The sentence an answer itself decides: too many attempts, a test account the menu could not sign in as, a code the
 * app has a sentence for, or an address already in use; none when the status and the step decide.
 */
const sentenceOfAnswer = ({
  refused,
  step,
  words
}: {
  readonly refused: BetterAuthRefused
  readonly step: AuthStep
  readonly words: WordsShape
}): O.Option<string> => {
  if (O.contains(refused.status, 429)) return O.some(tooManyAttempts)
  // A test account the menu could not sign in as has its own sentence, whatever the code: the person typed nothing to
  // check. With no answer at all, the connection is what to check.
  if (AuthStep.is.SignInAs(step) && O.isSome(refused.status)) return O.some(signInAsRefused)
  if (O.contains(refused.code, "BANNED_USER")) return O.some(words.say("Banned", socialSignInProblemBook))
  // A code the app has a sentence for; no code, or one it does not know, is said by the status, then by the step.
  const credential = O.flatMap(refused.code, (code) => R.get(credentialProblems, code))
  if (O.isSome(credential)) return O.some(words.say(credential.value, signInBook))
  const known = O.flatMap(refused.code, (code) => R.get(byCode, code))
  return O.orElse(known, () => (O.contains(refused.sentence, "Email already in use") ? O.some(addressTaken) : O.none()))
}

/** The sentence the status and the step decide: a session that ended, a closed sign-up, no answer, or not done. */
const sentenceOfStatus = ({
  refused,
  step
}: {
  readonly refused: BetterAuthRefused
  readonly step: AuthStep
}): string => {
  if (O.contains(refused.status, 401) && !AuthStep.is.SignIn(step) && !AuthStep.is.SignUp(step)) {
    return "You are no longer signed in. Reload the page and sign in again."
  }
  if (O.contains(refused.status, 403) && AuthStep.is.SignUp(step)) return signUpClosed
  if (O.isNone(refused.status)) return "The server could not be reached. Check the connection and try again."
  return notDone(step)
}

/**
 * For a {@link BetterAuthRefused}, check for too many attempts first, then a test account the menu could
 * not sign in as, then a banned account from {@link socialSignInProblemBook}. For a code in
 * {@link credentialProblems}, read the message from {@link signInBook}. Otherwise look up the code in
 * {@link byCode}, then check for an email address already in use.
 * Fall back to an expired session (outside sign-in and sign-up), a closed sign-up, no response, and
 * finally the failure at the requested {@link AuthStep}.
 *
 * **Details**
 *
 * The optional `words` reader ({@link WordsShape}) supplies the banned-account and credential messages
 * and defaults to English.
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
  step,
  words
}: {
  readonly refused: BetterAuthRefused
  readonly step: AuthStep
  readonly words?: WordsShape
}): string => {
  const answered = O.match(O.fromNullishOr(words), {
    onNone: () => sentenceOfAnswer({ refused, step, words: English.words }),
    onSome: (reader) => sentenceOfAnswer({ refused, step, words: reader })
  })
  if (O.isSome(answered)) return answered.value
  return sentenceOfStatus({ refused, step })
}

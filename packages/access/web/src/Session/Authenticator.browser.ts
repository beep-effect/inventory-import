/**
 * The authenticator settings' calls to the browser auth driver.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { accountSettings, withFreshAccount } from "@beep/better-auth/Client"
import { ChallengeResponse } from "@beep/better-auth/ClientSchema"

import { takeChallenge } from "../SignIn/Turnstile.browser.ts"
import * as AuthenticatorState from "./Authenticator.state.ts"
import { withFreshSignIn } from "./FreshSignIn.atoms.ts"
import * as RecoveryCodesState from "./RecoveryCodes.state.ts"

const protectedRequest = <A, E, R>(request: Effect.Effect<A, E, R>) =>
  request.pipe(Effect.provideServiceEffect(ChallengeResponse, takeChallenge))

/**
 * Read whether this account has enrolled and which proof it can present.
 *
 * @category programs
 */
export const readAuthenticator = accountSettings.authenticatorStatus

/**
 * Fulfill one enrollment intent and map the outcome to the machine.
 *
 * @category programs
 */
export const runEnrollment = ({
  intent,
  userId
}: {
  readonly intent: AuthenticatorState.Intent
  readonly userId: string
}) => {
  const messages = AuthenticatorState.Message.cases
  return AuthenticatorState.Intent.match(intent, {
    StartWithPassword: ({ password }) =>
      accountSettings.enrollAuthenticator(O.some(password)).pipe(Effect.map(messages.SetupIssued.make)),
    SendCode: ({ email }) =>
      protectedRequest(accountSettings.requestAuthenticatorEnrollmentCode(email)).pipe(
        Effect.as(messages.CodeSent.make({}))
      ),
    StartWithEmail: ({ email, code }) =>
      protectedRequest(accountSettings.redeemAuthenticatorEnrollmentCode({ email, code })).pipe(
        Effect.andThen(accountSettings.enrollAuthenticator(O.none())),
        Effect.map(messages.SetupIssued.make)
      ),
    Verify: ({ code }) => accountSettings.verifyAuthenticator(code).pipe(Effect.as(messages.Verified.make({})))
  }).pipe(
    withFreshAccount(userId),
    Effect.orElseSucceed(() => messages.Failed.make({}))
  )
}

/**
 * Replace the codes, using the in-place fresh sign-in and bound retry when required by the server.
 *
 * @category programs
 */
export const runReplacement = ({
  intent,
  userId
}: {
  readonly intent: RecoveryCodesState.Intent
  readonly userId: string
}) => {
  const messages = RecoveryCodesState.Message.cases
  return accountSettings.regenerateBackupCodes(intent.password).pipe(
    withFreshAccount(userId),
    withFreshSignIn,
    Effect.match({
      onSuccess: (codes) => messages.Replaced.make({ codes }),
      onFailure: () => messages.Failed.make({})
    })
  )
}

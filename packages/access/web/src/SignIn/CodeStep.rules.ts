/**
 * How a code step says a refusal: the {@link CodeStepProblem} that selects the sentence in the step's words, and
 * the seconds the server asked to wait.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { readScalarForm } from "@inventory/form/ScalarForm.browser"

import { CodeStepProblem } from "./CodeStepProblem.catalog.ts"
import { CodePurpose } from "./values/CodePurpose.value.ts"

/**
 * The seconds to wait before another try, or zero when the error carries no {@link BetterAuthRefused} retry delay.
 *
 * @category getters
 */
export const retryAfterOf = (error: unknown): number =>
  BetterAuthRefused.is(error)
    ? O.match(error.retryAfter, { onNone: () => 0, onSome: (seconds) => Math.max(seconds, 0) })
    : 0

/**
 * The fallback {@link CodeStepProblem} for a {@link CodePurpose} when a check has no provider code the step knows.
 *
 * @category getters
 */
export const checkFailureOf = CodePurpose.match({
  SignIn: (): CodeStepProblem => "SignInFailed",
  ResetPassword: (): CodeStepProblem => "ResetFailed",
  VerifyAddress: (): CodeStepProblem => "VerifyFailed",
  CurrentAddress: (): CodeStepProblem => "ChangeFailed",
  NewAddress: (): CodeStepProblem => "ChangeFailed"
})

const codeProblems: R.ReadonlyRecord<string, CodeStepProblem> = {
  INVALID_OTP: "WrongEmailCode",
  OTP_EXPIRED: "ExpiredEmailCode",
  OTP_HAS_EXPIRED: "ExpiredEmailCode",
  TOO_MANY_ATTEMPTS: "EmailAttemptsUsed",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "EmailAttemptsUsed",
  INVALID_CODE: "WrongAuthenticatorCode",
  INVALID_BACKUP_CODE: "WrongRecoveryCode",
  INVALID_TWO_FACTOR_COOKIE: "ExpiredChallenge",
  INVALID_EMAIL: "InvalidEmail",
  USER_ALREADY_EXISTS: "AddressTaken",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "AddressTaken",
  PASSWORD_TOO_SHORT: "PasswordTooShort",
  PASSWORD_TOO_LONG: "PasswordTooLong",
  PASSWORD_COMPROMISED: "PasswordCompromised",
  MISSING_RESPONSE: "ChallengeMissing",
  VERIFICATION_FAILED: "ChallengeRefused",
  BANNED_USER: "Banned"
}

const secondFactorProblems: R.ReadonlyRecord<string, CodeStepProblem> = {
  OTP_EXPIRED: "ExpiredAuthenticatorCode",
  OTP_HAS_EXPIRED: "ExpiredAuthenticatorCode",
  TOO_MANY_ATTEMPTS: "SecondFactorAttemptsUsed",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "SecondFactorAttemptsUsed"
}

const unrecognizedRefusal = ({
  error,
  fallback
}: {
  readonly error: BetterAuthRefused
  readonly fallback: CodeStepProblem
}): CodeStepProblem => {
  if (O.isNone(error.status)) return "Disconnected"
  if (O.contains(error.sentence, "Email already in use")) return "AddressTaken"
  if (fallback === "ChangeFailed" && O.contains(error.status, 401)) return "SessionEnded"
  return fallback
}

/**
 * Selects the {@link CodeStepProblem} to render in the current language for a refusal such as {@link BetterAuthRefused}.
 * A {@link ChunkNotLoaded} error always selects `Reload`. For `Check`, the caller uses {@link checkFailureOf}
 * to choose the fallback for the code’s purpose.
 * The same provider code can give different next steps depending on whether the proof came from email or an
 * authenticator.
 *
 * @category getters
 */
export const codeProblemOf =
  (step: "Send" | "Check" | "SecondFactor") =>
  ({ error, fallback }: { readonly error: unknown; readonly fallback: CodeStepProblem }): CodeStepProblem => {
    if (ChunkNotLoaded.is(error)) return "Reload"
    if (!BetterAuthRefused.is(error)) return fallback
    if (step === "Send" && retryAfterOf(error) > 0) return "WaitToSend"
    if (O.contains(error.status, 429)) return "RateLimited"
    const known = O.flatMap(error.code, (code) =>
      O.orElse(step === "SecondFactor" ? R.get(secondFactorProblems, code) : O.none(), () => R.get(codeProblems, code))
    )
    if (O.isSome(known)) return known.value
    return unrecognizedRefusal({ error, fallback })
  }

const secret = S.RedactedFromValue(S.String)

/**
 * Read the address box of a code step's form with {@link readScalarForm}.
 *
 * @category getters
 */
export const readAddressOf = (form: HTMLFormElement) =>
  O.map(
    readScalarForm(S.Struct({ email: secret.annotateKey({ description: "Address the code goes to" }) }))(form),
    ({ email }) => email
  )

/**
 * Use {@link readScalarForm} to read the code and, where present, a new password or a new address.
 * {@link needsSecond} identifies the purposes that require that box.
 *
 * @category getters
 */
export const readCodeOf = readScalarForm(
  S.Struct({
    code: secret.annotateKey({ description: "Code from the email" }),
    second: secret
      .annotateKey({ description: "The step's second box: a new password or a new address" })
      .pipe(S.OptionFromOptionalKey)
  })
)

/**
 * True for a {@link CodePurpose} whose code is sent with a second box: a reset's new password, or the new address
 * of a change.
 *
 * @category predicates
 */
export const needsSecond = (purpose: CodePurpose): boolean =>
  CodePurpose.is.ResetPassword(purpose) || CodePurpose.is.CurrentAddress(purpose)

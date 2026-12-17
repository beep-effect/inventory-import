/**
 * How a code step says a refusal: the sentence in the step's words, and the seconds the server asked to wait.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { sayError } from "@inventory/client/SayError.rules"
import { readScalarForm } from "@inventory/form/ScalarForm.browser"

import { emailCodeWords } from "../Access/AuthWords.data.ts"
import { authSentence } from "../Access/AuthWords.rules.ts"
import { AuthStep } from "../Access/values/AuthStep.value.ts"
import { CodePurpose } from "./values/CodePurpose.value.ts"

/**
 * The step whose words say a purpose's refusals.
 *
 * @category getters
 */
export const stepOfPurpose = CodePurpose.match({
  SignIn: () => AuthStep.Enum.SignIn,
  ResetPassword: () => AuthStep.Enum.ResetPassword,
  VerifyAddress: () => AuthStep.Enum.VerifyEmail,
  CurrentAddress: () => AuthStep.Enum.ChangeEmail,
  NewAddress: () => AuthStep.Enum.ChangeEmail
})

/**
 * The person's sentence for a failed send or check, in the step's words.
 *
 * @category getters
 */
export const problemOf =
  (step: AuthStep) =>
  (error: unknown): string =>
    retryAfterOf(error) > 0
      ? emailCodeWords.waitToSend
      : sayError(error, {
          fields: {},
          refusal: (caught) =>
            BetterAuthRefused.is(caught)
              ? O.some({ title: emailCodeWords.refusedTitle, sentence: authSentence({ refused: caught, step }) })
              : O.none()
        }).sentence

/**
 * The seconds the server asked to wait before another try: 0 when it asked none.
 *
 * @category getters
 */
export const retryAfterOf = (error: unknown): number =>
  BetterAuthRefused.is(error)
    ? O.match(error.retryAfter, { onNone: () => 0, onSome: (seconds) => Math.max(seconds, 0) })
    : 0

const secret = S.RedactedFromValue(S.String)

/**
 * Read the address box of a code step's form.
 *
 * @category getters
 */
export const readAddressOf = (form: HTMLFormElement) =>
  O.map(
    readScalarForm(S.Struct({ email: secret.annotateKey({ description: "Address the code goes to" }) }))(form),
    ({ email }) => email
  )

/**
 * Read the code of a code step's form, with its second box (a new password or a new address) where it has one.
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
 * True for a purpose whose code is sent with a second box: a reset's new password, or the new address of a change.
 *
 * @category predicates
 */
export const needsSecond = (purpose: CodePurpose): boolean =>
  CodePurpose.is.ResetPassword(purpose) || CodePurpose.is.CurrentAddress(purpose)

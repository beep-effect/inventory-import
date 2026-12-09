/**
 * The sentence `sayError` gives a refused email-code step, in the app's words for that step.
 *
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { sayError } from "@inventory/client/SayError.rules"

import { emailCodeWords } from "../Access/AuthWords.data.ts"
import { authSentence } from "../Access/AuthWords.rules.ts"
import type { AuthStep } from "../Access/values/AuthStep.value.ts"

const sentenceOf = (step: AuthStep) => (error: unknown) =>
  sayError(error, {
    fields: {},
    refusal: (caught) =>
      S.is(BetterAuthRefused)(caught)
        ? O.some({ title: emailCodeWords.refusedTitle, sentence: authSentence({ refused: caught, step }) })
        : O.none()
  }).sentence

/**
 * The alert for a failed email-code step, or none while it is in flight or it succeeded.
 *
 * @category getters
 */
export const codeAlert = (step: AuthStep) => (result: AsyncResult.AsyncResult<unknown, unknown>) => {
  if (!AsyncResult.isFailure(result) || result.waiting) return O.none<string>()
  return result.cause.pipe(Cause.findErrorOption, O.map(sentenceOf(step)))
}

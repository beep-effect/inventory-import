/**
 * Wrong, expired and recovery codes remain distinct through classification by {@link codeProblemOf} and
 * rendering by {@link codeStepProblemBook}.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import type { Book } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"
import { Made, sourceHashOf } from "@beep/locale/Entry"
import * as Formatters from "@beep/locale/Formatters"
import { LocaleTag } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"
import { wordsFor } from "@beep/locale/Words"

import { CodeStepStatus, codeStepStatusBook } from "../../src/SignIn/CodeStep.catalog.ts"
import { codeProblemOf } from "../../src/SignIn/CodeStep.rules.ts"
import { CodeStepProblem, codeStepProblemBook } from "../../src/SignIn/CodeStepProblem.catalog.ts"

const refusal = (code: string) =>
  BetterAuthRefused.make({
    status: O.some(400),
    code: O.some(code),
    sentence: O.some("Provider text must stay off the screen.")
  })

const secondFactorProblem = (code: string) =>
  codeProblemOf("SecondFactor")({ error: refusal(code), fallback: "SignInFailed" })

describe("CodeStep messages", () => {
  it("distinguishes wrong authenticator, expired and recovery codes", () => {
    expect(secondFactorProblem("INVALID_CODE")).toBe("WrongAuthenticatorCode")
    expect(secondFactorProblem("OTP_HAS_EXPIRED")).toBe("ExpiredAuthenticatorCode")
    expect(secondFactorProblem("INVALID_TWO_FACTOR_COOKIE")).toBe("ExpiredChallenge")
    expect(secondFactorProblem("INVALID_BACKUP_CODE")).toBe("WrongRecoveryCode")
  })

  it("gives the next action for the step that ran out of attempts", () => {
    const error = refusal("TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE")
    const email = codeProblemOf("Check")({ error, fallback: "SignInFailed" })
    const app = codeProblemOf("SecondFactor")({ error, fallback: "SignInFailed" })
    const say = English.words.say(codeStepProblemBook)
    expect(say(email)).toBe("Too many attempts. Request another code.")
    expect(say(app)).toBe("Too many attempts. Go back and sign in with your password again.")
  })

  it("reads an already classified refusal in the current reader's language", () => {
    const problem = secondFactorProblem("INVALID_BACKUP_CODE")
    const spanish = wordsFor(
      Formatters.make(Reader.make({ tag: LocaleTag.Enum.es, zone: DateTime.zoneMakeNamedUnsafe("UTC") }))
    )
    // Fixture translation exercises locale selection independently of the generated translation fill.
    const text = "Ese código de recuperación no es válido o ya se usó."
    const book = {
      cases: CodeStepProblem,
      en: codeStepProblemBook.en,
      "es-MX": {},
      es: {
        WrongRecoveryCode: {
          text,
          sourceHash: sourceHashOf(codeStepProblemBook.en.WrongRecoveryCode),
          made: Made.cases.Written.make({}),
          reviewed: true
        }
      }
    } satisfies Book<typeof CodeStepProblem>
    expect(spanish.say(problem, book)).toBe(text)
  })

  it("renders the typed address in the conditional text and the seconds in the countdown", () => {
    const say = English.words.say(codeStepStatusBook)
    expect(say(CodeStepStatus.cases.SignIn.make({ address: "dana@example.com" }))).toBe(
      "If dana@example.com can sign in, a six-digit code is on its way to it."
    )
    expect(say(CodeStepStatus.cases.ResendIn.make({ seconds: 42 }))).toBe("Send another code in 42 s")
  })
})

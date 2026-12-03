/**
 * A Better Auth refusal is said in the app's sentence for its code, never in Better Auth's own text.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { signInAsRefused, signUpClosed, tooManyAttempts } from "@inventory/access-web/Access/AuthWords.data"
import { AuthStep } from "@inventory/access-web/Access/values/AuthStep.value"

import { authSentence } from "../../src/Access/AuthWords.rules.ts"

/** Better Auth's own text, which no sentence may show. */
const providerText = "Provider text the person must not read"

const refusal = (answer: { readonly status: O.Option<number>; readonly code: O.Option<string> }) =>
  BetterAuthRefused.make({ ...answer, sentence: O.some(providerText) })

describe("authSentence", () => {
  it.each([
    {
      code: "INVALID_EMAIL_OR_PASSWORD",
      step: "sign-in",
      said: "The email or password is wrong. Check both, then sign in again."
    },
    {
      code: "USER_ALREADY_EXISTS",
      step: "sign-up",
      said: "An account with this email already exists. Sign in instead, or use another email."
    },
    {
      code: "PASSWORD_COMPROMISED",
      step: "sign-up",
      said: "This password has appeared in a data breach. Choose another one."
    },
    { code: "INVALID_EMAIL", step: "sign-up", said: "Email was not accepted. Check it and try again." },
    {
      code: "ORGANIZATION_SLUG_ALREADY_TAKEN",
      step: "create-organization",
      said: "An organization with this name already exists. Choose another name."
    },
    {
      code: "USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION",
      step: "switch",
      said: "You are no longer a member of that organization. Reload to see the organizations you belong to."
    },
    {
      code: "ORGANIZATION_NOT_FOUND",
      step: "switch",
      said: "That organization no longer exists. Reload to see the organizations you belong to."
    }
  ] as const)("says $code at $step in the app's sentence", ({ code, step, said }) => {
    expect(authSentence({ refused: refusal({ status: O.some(400), code: O.some(code) }), step })).toBe(said)
  })

  it("says too many attempts before any code", () => {
    expect(
      authSentence({ refused: refusal({ status: O.some(429), code: O.some("USER_ALREADY_EXISTS") }), step: "sign-up" })
    ).toBe(tooManyAttempts)
  })

  it("says a sign-up refused 403 with no code as closed, and the same refusal elsewhere by what did not happen", () => {
    expect(authSentence({ refused: refusal({ status: O.some(403), code: O.none() }), step: "sign-up" })).toBe(
      signUpClosed
    )
    expect(authSentence({ refused: refusal({ status: O.some(403), code: O.none() }), step: "switch" })).toBe(
      "The organization was not opened. Try again."
    )
  })

  it("says an ended session outside the sign-in page, and not on it", () => {
    expect(authSentence({ refused: refusal({ status: O.some(401), code: O.none() }), step: "switch" })).toBe(
      "You are no longer signed in. Reload the page and sign in again."
    )
    expect(authSentence({ refused: refusal({ status: O.some(401), code: O.none() }), step: "sign-in" })).toBe(
      "You were not signed in. Try again."
    )
  })

  it("says a refusal that brought no answer as the server not reached", () => {
    expect(authSentence({ refused: refusal({ status: O.none(), code: O.none() }), step: "sign-out" })).toBe(
      "The server could not be reached. Check the connection and try again."
    )
  })

  it("says a test account the menu could not sign in as in its own sentence, whatever its code", () => {
    expect(signInAsRefused).toBe(
      "That account could not be signed in. Try again, or sign out and sign in with its email."
    )
    for (const answer of [
      { status: O.some(401), code: O.some("INVALID_EMAIL_OR_PASSWORD") },
      { status: O.some(400), code: O.some("FUTURE_REFUSAL") },
      { status: O.some(500), code: O.none() }
    ]) {
      expect(authSentence({ refused: refusal(answer), step: "sign-in-as" })).toBe(signInAsRefused)
    }
    expect(authSentence({ refused: refusal({ status: O.some(429), code: O.none() }), step: "sign-in-as" })).toBe(
      tooManyAttempts
    )
    expect(authSentence({ refused: refusal({ status: O.none(), code: O.none() }), step: "sign-in-as" })).toBe(
      "The server could not be reached. Check the connection and try again."
    )
  })

  it.each(A.filter(AuthStep.literals, (step) => !AuthStep.is["sign-in-as"](step)))(
    "says an unknown code at %s by what did not happen, never in Better Auth's text",
    (step) => {
      const said = authSentence({ refused: refusal({ status: O.some(400), code: O.some("FUTURE_REFUSAL") }), step })
      expect(said).not.toContain(providerText)
      expect(said).toMatch(/ Try again\.$/)
    }
  )
})

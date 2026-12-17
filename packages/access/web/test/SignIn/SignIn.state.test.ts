/**
 * The sign-in card's second factor: a correct password moves the card to it, a refusal is said in the card, and the
 * session is read again only once the proof was accepted.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import * as SignInState from "@inventory/access-web/SignIn/SignIn.state"

const { Intent, Message, State } = SignInState
const after =
  (messages: ReadonlyArray<SignInState.Message>) =>
  (state: SignInState.State): SignInState.State =>
    A.reduce(messages, state, (at, message) => SignInState.update(at, message).state)
const asked = Message.cases.SecondFactorAsked.make({ methods: ["totp"] })
const code = Redacted.make("123456")
const submit = Message.cases.Submit.make({ code })

describe("SignIn.state", () => {
  it("moves to the second factor and shows its view when a correct password asks for one", () => {
    const next = SignInState.update(SignInState.initial, asked)
    expect(next.state).toEqual(
      State.cases.Proving.make({ methods: ["totp"], proof: "Authenticator", trust: false, problem: O.none() })
    )
    expect(next.intents).toEqual([Intent.cases.ShowSecondFactor.make({})])
  })

  it("checks the chosen proof with the browser's trust", () => {
    const proving = after([asked, Message.cases.TrustChosen.make({ trust: true })])(SignInState.initial)
    const next = SignInState.update(proving, submit)
    expect(State.guards.Checking(next.state)).toBe(true)
    expect(next.intents).toEqual([Intent.cases.Verify.make({ proof: "Authenticator", code, trust: true })])
  })

  it("says a refusal in the card and keeps the proof chosen", () => {
    const refused = after([
      asked,
      Message.cases.ProofChosen.make({ proof: "RecoveryCode" }),
      submit,
      Message.cases.Refused.make({ problem: "WrongRecoveryCode" })
    ])(SignInState.initial)
    expect(refused).toEqual(
      State.cases.Proving.make({
        methods: ["totp"],
        proof: "RecoveryCode",
        trust: false,
        problem: O.some("WrongRecoveryCode")
      })
    )
  })

  it("reads the session again only once the proof was accepted", () => {
    const checking = after([asked, submit])(SignInState.initial)
    const next = SignInState.update(checking, Message.cases.Accepted.make({}))
    expect(next.state).toEqual(SignInState.initial)
    expect(next.intents).toEqual([Intent.cases.RefreshSession.make({})])
    expect(SignInState.update(SignInState.initial, Message.cases.Accepted.make({})).intents).toEqual([])
  })

  it("on a page opened at the step's address, assumes an authenticator", () => {
    const next = SignInState.update(SignInState.initial, submit)
    expect(next.intents).toEqual([Intent.cases.Verify.make({ proof: "Authenticator", code, trust: false })])
  })

  it("offers a recovery code only to an account with an authenticator", () => {
    expect(SignInState.offersRecovery(SignInState.assumed)).toBe(true)
    const otpOnly = after([Message.cases.SecondFactorAsked.make({ methods: ["otp"] })])(SignInState.initial)
    expect(State.guards.Proving(otpOnly) && SignInState.offersRecovery(otpOnly)).toBe(false)
  })

  it("does not send an authenticator proof when the server asks only for an unsupported factor", () => {
    const otpOnly = after([Message.cases.SecondFactorAsked.make({ methods: ["otp"] })])(SignInState.initial)
    expect(SignInState.update(otpOnly, submit)).toEqual({ state: otpOnly, intents: [] })
  })

  it("checks a recovery code without asking to trust the browser", () => {
    const proving = after([
      asked,
      Message.cases.TrustChosen.make({ trust: true }),
      Message.cases.ProofChosen.make({ proof: "RecoveryCode" })
    ])(SignInState.initial)
    expect(SignInState.update(proving, submit).intents).toEqual([
      Intent.cases.Verify.make({ proof: "RecoveryCode", code, trust: false })
    ])
  })

  it("goes back to the password form", () => {
    const next = SignInState.update(after([asked])(SignInState.initial), Message.cases.Restart.make({}))
    expect(next).toEqual({ state: SignInState.initial, intents: [Intent.cases.ShowPassword.make({})] })
  })
})

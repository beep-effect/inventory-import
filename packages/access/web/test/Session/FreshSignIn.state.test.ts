/**
 * The fresh sign-in prompt driven by {@link FreshSignInState.update}: it opens when the server asks, says a
 * refusal in place, and lets the waiting action go on only once the person proved it is them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import * as FreshSignInState from "@inventory/access-web/Session/FreshSignIn.state"

import { FreshSignInProblem } from "../../src/Session/FreshSignIn.catalog.ts"
import { afterMessages } from "../support/afterMessages.ts"

const { Intent, Message, State } = FreshSignInState
const after = afterMessages<FreshSignInState.State, FreshSignInState.Message>(FreshSignInState.update)
const needed = Message.cases.Needed.make({ passkeyAvailable: true, emailCodeAvailable: false })
const password = Redacted.make("local-test-password")
const open = after([needed])(FreshSignInState.initial)

const checkingPassword = after([Message.cases.PasswordGiven.make({ password })])(open)
const challenged = after([Message.cases.SecondFactorAsked.make({ methods: ["totp"] })])(checkingPassword)
const code = Redacted.make("123456")
const enteredCode = Message.cases.CodeGiven.make({ code })
const close = Message.cases.Closed.make({})

describe("FreshSignIn.state", () => {
  it("opens at the password when the server asks", () => {
    expect(open).toEqual(
      State.cases.Asking.make({ way: "Password", passkeyAvailable: true, emailCodeAvailable: false, problem: O.none() })
    )
  })

  it("checks the password, then lets the waiting action be tried again", () => {
    const checking = FreshSignInState.update(open, Message.cases.PasswordGiven.make({ password }))
    expect(checking.intents).toEqual([Intent.cases.CheckPassword.make({ password })])
    expect(FreshSignInState.update(checking.state, Message.cases.Accepted.make({}))).toEqual({
      state: FreshSignInState.initial,
      intents: [Intent.cases.Resume.make({ again: true })]
    })
  })

  it("says a refusal in place and keeps the way", () => {
    const refused = after([
      Message.cases.WayChosen.make({ way: "Passkey" }),
      Message.cases.PasskeyChosen.make({}),
      Message.cases.Refused.make({ problem: FreshSignInProblem.cases.PromptClosed.make({}) })
    ])(open)
    expect(refused).toEqual(
      State.cases.Asking.make({
        way: "Passkey",
        passkeyAvailable: true,
        emailCodeAvailable: false,
        problem: O.some(FreshSignInProblem.cases.PromptClosed.make({}))
      })
    )
  })

  it("fails the waiting action as it was when the prompt is closed", () => {
    expect(FreshSignInState.update(open, Message.cases.Closed.make({}))).toEqual({
      state: FreshSignInState.initial,
      intents: [Intent.cases.Resume.make({ again: false })]
    })
    expect(FreshSignInState.update(FreshSignInState.initial, Message.cases.Closed.make({})).intents).toEqual([])
  })

  it("asks for nothing on a proof while none is being checked", () => {
    expect(FreshSignInState.update(open, Message.cases.Accepted.make({})).intents).toEqual([])
  })
})

describe("the second-factor step", () => {
  it("keeps the original action waiting until the authenticator code is verified", () => {
    expect(challenged).toEqual(
      State.cases.Challenge.make({
        way: "Password",
        passkeyAvailable: true,
        emailCodeAvailable: false,
        methods: ["totp"],
        proof: "Authenticator",
        problem: O.none()
      })
    )
    expect(FreshSignInState.update(challenged, Message.cases.Accepted.make({}))).toEqual({
      state: challenged,
      intents: []
    })
    const verifying = FreshSignInState.update(challenged, enteredCode)
    expect(verifying.intents).toEqual([Intent.cases.Verify.make({ proof: "Authenticator", code })])
    expect(FreshSignInState.update(verifying.state, enteredCode).intents).toEqual([])
    expect(FreshSignInState.update(verifying.state, close).intents).toEqual([])
    expect(FreshSignInState.update(verifying.state, Message.cases.Accepted.make({})).intents).toEqual([
      Intent.cases.Resume.make({ again: true })
    ])
  })

  it("checks a recovery code and keeps that method when the code is refused", () => {
    const recovery = after([Message.cases.ProofChosen.make({ proof: "RecoveryCode" })])(challenged)
    const verifying = FreshSignInState.update(recovery, enteredCode)
    expect(verifying.intents).toEqual([Intent.cases.Verify.make({ proof: "RecoveryCode", code })])
    const retry = FreshSignInState.update(
      verifying.state,
      Message.cases.Refused.make({
        problem: FreshSignInProblem.cases.RecoveryWrong.make({})
      })
    )
    expect(retry).toEqual({
      state: State.cases.Challenge.make({
        way: "Password",
        passkeyAvailable: true,
        emailCodeAvailable: false,
        methods: ["totp"],
        proof: "RecoveryCode",
        problem: O.some(FreshSignInProblem.cases.RecoveryWrong.make({}))
      }),
      intents: []
    })
    expect(FreshSignInState.update(retry.state, enteredCode).intents).toEqual(verifying.intents)
  })

  it("uses recovery when the account has no authenticator app", () => {
    const recovery = after([Message.cases.SecondFactorAsked.make({ methods: ["otp"] })])(checkingPassword)
    expect(FreshSignInState.update(recovery, Message.cases.ProofChosen.make({ proof: "Authenticator" })).state).toBe(
      recovery
    )
    expect(FreshSignInState.update(recovery, enteredCode).intents).toEqual([
      Intent.cases.Verify.make({ proof: "RecoveryCode", code })
    ])
  })

  it("requires restoration before closing after a committed proof loses its workspace", () => {
    const recovery = after([Message.cases.RestoreFailed.make({})])(checkingPassword)
    expect(State.guards.Recovery(recovery)).toBe(true)
    expect(FreshSignInState.update(recovery, enteredCode).intents).toEqual([])
    const closing = FreshSignInState.update(recovery, close)
    expect(closing.intents).toEqual([Intent.cases.Restore.make({})])
    expect(FreshSignInState.update(closing.state, Message.cases.RestoreFailed.make({})).state).toEqual(recovery)
    expect(FreshSignInState.update(closing.state, Message.cases.Restored.make({})).intents).toEqual([
      Intent.cases.Resume.make({ again: false })
    ])
  })

  it("restores the original account before closing or starting over", () => {
    const closing = FreshSignInState.update(challenged, close)
    expect(closing.intents).toEqual([Intent.cases.Restore.make({})])
    expect(FreshSignInState.update(closing.state, Message.cases.Restored.make({})).intents).toEqual([
      Intent.cases.Resume.make({ again: false })
    ])
    const failedClose = FreshSignInState.update(closing.state, Message.cases.RestoreFailed.make({}))
    expect(State.guards.Recovery(failedClose.state)).toBe(true)
    expect(failedClose.intents).toEqual([])
    const starting = FreshSignInState.update(challenged, Message.cases.StartAgain.make({}))
    expect(starting.intents).toEqual([Intent.cases.Restore.make({})])
    const failed = FreshSignInState.update(starting.state, Message.cases.RestoreFailed.make({}))
    expect(State.guards.Recovery(failed.state)).toBe(true)
    expect(failed.intents).toEqual([])
    expect(FreshSignInState.update(starting.state, Message.cases.Restored.make({}))).toEqual({
      state: open,
      intents: []
    })
  })
})

describe("fresh email codes", () => {
  const request = Message.cases.EmailRequested.make({})
  const submit = Message.cases.EmailCodeGiven.make({ code })
  const enabled = after([Message.cases.Needed.make({ passkeyAvailable: false, emailCodeAvailable: true })])(
    FreshSignInState.initial
  )
  const sending = FreshSignInState.update(enabled, request)
  const sent = after([Message.cases.EmailSent.make({})])(sending.state)

  it("requires the feature and a successful send before accepting a code", () => {
    expect(FreshSignInState.update(open, request)).toEqual({ state: open, intents: [] })
    expect(after([Message.cases.WayChosen.make({ way: "EmailCode" })])(open)).toEqual(open)
    expect(FreshSignInState.update(enabled, submit).intents).toEqual([])
    expect(sending.intents).toEqual([Intent.cases.SendEmail.make({})])
    expect(after([request, Message.cases.Accepted.make({}), submit])(sending.state)).toEqual(sending.state)
    expect(FreshSignInState.update(sent, request).intents).toEqual(sending.intents)
  })

  it("keeps an expired code recoverable and retries only after proof", () => {
    const checking = FreshSignInState.update(sent, submit)
    expect(checking.intents).toEqual([Intent.cases.CheckEmailCode.make({ code })])
    const expired = after([Message.cases.Refused.make({ problem: FreshSignInProblem.cases.EmailExpired.make({}) })])(
      checking.state
    )
    expect(FreshSignInState.update(expired, request).intents).toEqual(sending.intents)
    expect(FreshSignInState.update(checking.state, Message.cases.Accepted.make({})).intents).toEqual([
      Intent.cases.Resume.make({ again: true })
    ])
  })
})

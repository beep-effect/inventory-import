/**
 * The fresh sign-in prompt: it opens when the server asks, says a refusal in place, and lets the waiting action go on
 * only once the person proved it is them.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import * as FreshSignInState from "@inventory/access-web/Session/FreshSignIn.state"

const { Intent, Message, State } = FreshSignInState
const after =
  (messages: ReadonlyArray<FreshSignInState.Message>) =>
  (state: FreshSignInState.State): FreshSignInState.State =>
    A.reduce(messages, state, (at, message) => FreshSignInState.update(at, message).state)
const needed = Message.cases.Needed.make({})
const password = Redacted.make("local-test-password")
const open = after([needed])(FreshSignInState.initial)

describe("FreshSignIn.state", () => {
  it("opens at the password when the server asks", () => {
    expect(open).toEqual(State.cases.Asking.make({ way: "Password", problem: O.none() }))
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
      Message.cases.Refused.make({ problem: "The passkey prompt was closed." })
    ])(open)
    expect(refused).toEqual(
      State.cases.Asking.make({ way: "Passkey", problem: O.some("The passkey prompt was closed.") })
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

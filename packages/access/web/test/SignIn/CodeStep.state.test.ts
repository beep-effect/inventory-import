/**
 * One emailed-code step under {@link CodeStepState.update}: the typed address is never lost, a wait from the
 * server counts down before another send, and a late answer leaves the step where the person took it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import * as CodeStepState from "@inventory/access-web/SignIn/CodeStep.state"

import { afterMessages } from "../support/afterMessages.ts"

const { Message, State } = CodeStepState
const address = Redacted.make("dana@example.com")
/** The state {@link afterMessages} reaches by applying each message in order with
 * {@link CodeStepState.update} and dropping the intents from each step. */
const after = afterMessages<CodeStepState.State, CodeStepState.Message>(CodeStepState.update)
const send = Message.cases.Send.make({ address })
const sent = Message.cases.Sent.make({})
const submit = Message.cases.Submit.make({ code: Redacted.make("123456"), second: O.none() })
const entering = after([send, sent])(CodeStepState.initial)

describe("CodeStep.state", () => {
  it("sends from the address box and asks the server to", () => {
    const next = CodeStepState.update(CodeStepState.initial, send)
    expect(State.guards.Sending(next.state)).toBe(true)
    expect(next.intents).toEqual([CodeStepState.Intent.cases.SendCode.make({ address })])
  })

  it("waits for the code once the server took the send", () => {
    expect(entering).toEqual(State.cases.Entering.make({ address, problem: O.none(), codeWrong: false, wait: 0 }))
  })

  it("keeps the address and starts the count-down when the first send is refused", () => {
    const next = pipe(CodeStepState.initial, CodeStepState.update(send), ({ state }) =>
      CodeStepState.update(state, Message.cases.SendRefused.make({ problem: "WaitToSend", wait: 42 }))
    )
    expect(next.state).toEqual(
      State.cases.Asking.make({ address: O.some(address), problem: O.some("WaitToSend"), wait: 42 })
    )
    expect(next.intents).toEqual([CodeStepState.Intent.cases.CountDown.make({})])
  })

  it("stays at the code box when sending another code is refused", () => {
    const refused = after([send, Message.cases.SendRefused.make({ problem: "WaitToSend", wait: 3 })])(entering)
    expect(refused).toEqual(
      State.cases.Entering.make({ address, problem: O.some("WaitToSend"), codeWrong: false, wait: 3 })
    )
  })

  it("sends nothing while the wait runs, and sends again once it has counted down", () => {
    const waiting = after([send, Message.cases.SendRefused.make({ problem: "WaitToSend", wait: 2 })])(entering)
    expect(CodeStepState.update(waiting, send)).toEqual({ state: waiting, intents: [] })
    const counted = after([Message.cases.Tick.make({}), Message.cases.Tick.make({}), Message.cases.Tick.make({})])(
      waiting
    )
    expect(CodeStepState.waitOf(counted)).toBe(0)
    expect(State.guards.Sending(after([send])(counted))).toBe(true)
  })

  it("checks the code with the address it was sent to", () => {
    const next = CodeStepState.update(entering, submit)
    expect(State.guards.Checking(next.state)).toBe(true)
    expect(next.intents).toEqual([
      CodeStepState.Intent.cases.CheckCode.make({ address, code: Redacted.make("123456"), second: O.none() })
    ])
  })

  it("comes back to the code box with the refusal's sentence, then ends when a code is right", () => {
    const refused = after([submit, Message.cases.Refused.make({ problem: "WrongEmailCode", wait: 0 })])(entering)
    expect(refused).toEqual(
      State.cases.Entering.make({ address, problem: O.some("WrongEmailCode"), codeWrong: true, wait: 0 })
    )
    expect(after([submit, Message.cases.Accepted.make({})])(refused)).toEqual(State.cases.Done.make({ address }))
  })

  it("leaves the code field valid when the new password was refused", () => {
    const refused = after([submit, Message.cases.Refused.make({ problem: "PasswordCompromised", wait: 0 })])(entering)
    expect(refused).toEqual(
      State.cases.Entering.make({ address, problem: O.some("PasswordCompromised"), codeWrong: false, wait: 0 })
    )
  })

  it("goes back to the address box with the address kept", () => {
    expect(after([Message.cases.Back.make({})])(entering)).toEqual(
      State.cases.Asking.make({ address: O.some(address), problem: O.none(), wait: 0 })
    )
  })

  it("leaves the step as it is for an answer that comes after the person went back", () => {
    const back = after([submit, Message.cases.Back.make({})])(entering)
    expect(State.guards.Checking(back)).toBe(true)
    const late = after([Message.cases.Back.make({}), Message.cases.Accepted.make({})])(entering)
    expect(State.guards.Asking(late)).toBe(true)
  })
})

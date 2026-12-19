/**
 * {@link AuthenticatorState.update} moves enrollment into the `Codes` case of {@link AuthenticatorState.State}
 * only after the authenticator has been verified.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Redacted from "effect/Redacted"

import * as AuthenticatorState from "@inventory/access-web/Session/Authenticator.state"

const { Intent, Message, State, initial, update } = AuthenticatorState
const email = Redacted.make("fixture@example.test")
const password = Redacted.make("test password")
const code = Redacted.make("123456")
const totpURI = Redacted.make("otpauth://totp/Fixture?secret=TESTKEY")
const backupCodes = [Redacted.make("fixture-code")]

describe("Authenticator.state", () => {
  it("keeps codes private until verification and drops the setup key immediately afterward", () => {
    const ask = update(initial, Message.cases.ChoosePassword.make({})).state
    const start = update(ask, Message.cases.PasswordGiven.make({ password }))
    expect(start).toEqual({
      state: State.cases.StartingWithPassword.make({}),
      intents: [Intent.cases.StartWithPassword.make({ password })]
    })
    expect(update(start.state, Message.cases.PasswordGiven.make({ password })).intents).toEqual([])
    const setup = update(start.state, Message.cases.SetupIssued.make({ totpURI, backupCodes })).state
    expect(State.guards.Scan(setup)).toBe(true)
    expect(update(setup, Message.cases.Verified.make({})).state).toEqual(setup)
    const verify = update(setup, Message.cases.TotpGiven.make({ code }))
    expect(verify.intents).toEqual([Intent.cases.Verify.make({ code })])
    expect(update(verify.state, Message.cases.Failed.make({})).state).toEqual(
      State.cases.Scan.make({ totpURI, backupCodes, refused: true })
    )
    const codes = update(verify.state, Message.cases.Verified.make({})).state
    expect(codes).toEqual(State.cases.Codes.make({ backupCodes }))
    expect(update(codes, Message.cases.Done.make({})).state).toEqual(State.cases.Enabled.make({}))
  })

  it("makes passwordless enrollment wait for a sent code and drops a cancelled setup", () => {
    const ask = update(initial, Message.cases.ChooseEmail.make({ email })).state
    const entered = Message.cases.EmailCodeGiven.make({ code })
    expect(update(ask, entered).intents).toEqual([])
    const sending = update(ask, Message.cases.SendCode.make({}))
    expect(sending.intents).toEqual([Intent.cases.SendCode.make({ email })])
    const sent = update(sending.state, Message.cases.CodeSent.make({})).state
    const checking = update(sent, entered)
    expect(checking.intents).toEqual([Intent.cases.StartWithEmail.make({ email, code })])
    const setup = update(checking.state, Message.cases.SetupIssued.make({ totpURI, backupCodes })).state
    const cancelled = update(setup, Message.cases.Cancel.make({})).state
    expect(cancelled).toEqual(initial)
    expect(update(cancelled, Message.cases.Verified.make({})).state).toEqual(initial)
  })
})

/**
 * {@link RecoveryCodesState.update} prevents the replacement request from running before confirmation or twice
 * while pending.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import * as RecoveryCodesState from "@inventory/access-web/Session/RecoveryCodes.state"

const { Intent, Message, State, initial, update } = RecoveryCodesState

it("confirms before replacing, allows retry after refusal, and forgets codes when done", () => {
  const password = O.some(Redacted.make("fixture password"))
  const confirm = Message.cases.Confirm.make({ password })
  expect(update(initial, confirm).intents).toEqual([])
  const warning = update(initial, Message.cases.Start.make({})).state
  expect(update(warning, Message.cases.Cancel.make({})).state).toEqual(initial)
  const pending = update(warning, confirm)
  expect(pending).toEqual({
    state: State.cases.Replacing.make({}),
    intents: [Intent.cases.Replace.make({ password })]
  })
  expect(update(pending.state, confirm).intents).toEqual([])
  const retry = update(pending.state, Message.cases.Failed.make({})).state
  expect(retry).toEqual(State.cases.Confirming.make({ refused: true }))
  const codes = [Redacted.make("new-fixture-code")]
  const replaced = update(pending.state, Message.cases.Replaced.make({ codes })).state
  expect(replaced).toEqual(State.cases.Codes.make({ codes }))
  expect(update(replaced, Message.cases.Done.make({})).state).toEqual(initial)
})

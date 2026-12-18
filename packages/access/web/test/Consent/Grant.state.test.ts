/** A review permits one decision through {@link GrantState.update} until the issuer refuses it.
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"

import * as GrantState from "@inventory/access-web/Consent/Grant.state"

const { Message, State, Intent, update, initial } = GrantState
it("ignores early, duplicate and completed choices and allows a failed save to be retried", () => {
  const allow = Message.cases.Chosen.make({ accept: true })
  const deny = Message.cases.Chosen.make({ accept: false })
  expect(update(initial, allow).intents).toEqual([])
  const ready = update(initial, Message.cases.Reviewed.make({})).state
  const saving = update(ready, allow)
  expect(saving.intents).toEqual([Intent.cases.Send.make({ accept: true })])
  expect(update(saving.state, deny).intents).toEqual([])
  const failed = update(saving.state, Message.cases.Failed.make({})).state
  const retry = update(failed, deny)
  expect(retry.intents).toEqual([Intent.cases.Send.make({ accept: false })])
  const done = update(retry.state, Message.cases.Saved.make({})).state
  expect(done).toEqual(State.cases.Finished.make({ accept: false }))
  expect(update(done, allow).intents).toEqual([])
})

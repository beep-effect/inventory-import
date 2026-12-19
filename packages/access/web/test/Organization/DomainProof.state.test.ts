/**
 * Check the proof flow in {@link DomainProofState.update} independently of DNS and the clipboard.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Redacted from "effect/Redacted"

import * as DomainProofState from "@inventory/access-web/Organization/DomainProof.state"

const { State, Message, Intent, initial, update } = DomainProofState
const request = Message.cases.Request.make({})
const verify = Message.cases.Verify.make({})
const failed = Message.cases.Failed.make({})
const verified = Message.cases.Verified.make({})
const token = Redacted.make("txt-value")

it("ignores early and duplicate checks, keeps a failed record for retry and drops it after proof", () => {
  expect(update(initial, verify).intents).toEqual([])
  const ask = update(initial, request)
  expect(ask.intents).toEqual([Intent.cases.Request.make({})])
  expect(update(ask.state, request).intents).toEqual([])
  expect(update(ask.state, verified).state).toEqual(ask.state)
  const ready = update(ask.state, Message.cases.Received.make({ token })).state
  const checking = update(ready, verify)
  expect(checking.intents).toEqual([Intent.cases.Verify.make({})])
  expect(update(checking.state, verify).intents).toEqual([])
  const retry = update(checking.state, failed).state
  expect(retry).toEqual(State.cases.Failed.make({ token }))
  expect(update(retry, request)).toEqual(ask)
  const done = update(update(retry, verify).state, verified).state
  expect(done).toEqual(State.cases.Verified.make({}))
  expect(update(done, request).intents).toEqual([])
})

it("retries a missing record without attempting verification", () => {
  const missing = update(update(initial, request).state, failed).state
  expect(State.guards.Missing(missing)).toBe(true)
  expect(update(missing, verify).intents).toEqual([])
  expect(update(missing, request)).toEqual(update(initial, request))
})

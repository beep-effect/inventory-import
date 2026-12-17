/**
 * Trace the state reached after a sequence of messages, leaving each machine's intents to its own tests.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

/** Apply messages in order with the machine's data-first update. */
export const afterMessages =
  <State, Message>(update: (state: State, message: Message) => { readonly state: State }) =>
  (messages: ReadonlyArray<Message>) =>
  (state: State): State =>
    A.reduce(messages, state, (at, message) => update(at, message).state)

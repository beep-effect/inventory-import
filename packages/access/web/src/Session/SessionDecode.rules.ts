/**
 * Reads the session answer through its Schema. The one thing a reader must not break: this is a module of its own,
 * asked for with the first session request, so the sign-in form is drawn before it arrives and the first download
 * carries neither Effect's Schema nor the contract (./Session.runtime.ts).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"

/**
 * Reads the session answer through its Schema. A module of its own, asked for with the first session request: the
 * sign-in form is drawn before it arrives, so the first download carries neither Effect's Schema nor the contract
 * (./Session.runtime.ts).
 */
const read = S.decodeEffect(S.fromJsonString(SessionState))

/**
 * Decode a JSON response into the signed-in or signed-out session state.
 *
 * @category converting
 */
export const decodeSession = Effect.fnUntraced(function* (
  input: string
): Effect.fn.Return<SessionState, S.SchemaError> {
  return yield* read(input)
})

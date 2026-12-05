/**
 * Decodes the session response with its schema. The sign-in screen loads `decodeSession` alongside the first
 * session request, keeping Effect Schema and the session contract out of the initial download.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"

/**
 * Reads the response body as a signed-in or signed-out session.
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

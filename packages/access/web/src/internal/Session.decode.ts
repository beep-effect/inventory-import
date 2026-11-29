/**
 * Reads the session answer through its Schema. The one thing a reader must not break: this is a module of its own,
 * asked for with the first session request, so the sign-in form is drawn before it arrives and the first download
 * carries neither Effect's Schema nor the contract (../Session.atoms.ts).
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"

/**
 * Reads the session answer through its Schema. A module of its own, asked for with the first session request: the
 * sign-in form is drawn before it arrives, so the first download carries neither Effect's Schema nor the contract
 * (../Session.atoms.ts).
 */
export const decodeSession = (input: unknown): Effect.Effect<SessionState, S.SchemaError> =>
  S.decodeUnknownEffect(SessionState)(input)

/**
 * Per-request Turnstile verification for the browser driver's protected calls.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"

import { $I } from "./internal/identity.ts"

/**
 * The managed widget response for a single sign-in request.
 *
 * @category references
 */
export const ChallengeResponse = Context.Reference<O.Option<Redacted.Redacted<string>>>($I.id("ChallengeResponse"), {
  defaultValue: O.none
})

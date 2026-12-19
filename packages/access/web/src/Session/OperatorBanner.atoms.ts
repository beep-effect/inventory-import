/**
 * Show the account an operator acts as until Better Auth restores the operator's own session.
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { stopImpersonating } from "@beep/better-auth/Client"

import { SessionState } from "@inventory/access-contract/Session/SessionState.read"
import { request } from "@inventory/client/Http.browser"

import { withAccountSelection } from "./AccountSelection.browser.ts"
import { accountChangeCompleted, session } from "./Session.atoms.ts"

/** The account {@link session} marks as impersonated, including when it has no organization. @category getters */
export const actingAs = Atom.map(session, (answer) =>
  answer.pipe(
    AsyncResult.value,
    O.flatMap((state) =>
      SessionState.guards.SignedOut(state) || O.isNone(state.impersonatorName) ? O.none() : O.some(state.email)
    )
  )
)

/** Release account-specific page state through {@link accountChangeCompleted} after {@link stopImpersonating}
 * changes the signed cookie. Where Web Locks are available, {@link withAccountSelection} serializes
 * the cookie change with account selections in other tabs.
 * @category programs
 */
export const stopActingAs = Atom.fn((_: void, get) =>
  stopImpersonating(request).pipe(
    withAccountSelection,
    Effect.tap(() => Effect.sync(() => get.set(accountChangeCompleted, undefined)))
  )
)

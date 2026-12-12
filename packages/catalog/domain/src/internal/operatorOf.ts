/**
 * Forwards the actor's `operator` field without reading it, so symbolic proofs and model searches do not branch
 * every command path on `Some` vs `None`.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"

import type { DisplayName } from "@inventory/kernel/Text"

import type { Actor } from "../Actor/Actor.context.ts"

/**
 * Returns a plain single-key object holding `actor.operator` by rest-destructuring the other keys, keeping an
 * unread `Pending` option intact across `new Event({ ..., ...operatorOf(actor) })` construction.
 *
 * @category constructors
 */
export const operatorOf = (actor: Actor): { readonly operator: O.Option<DisplayName> } => {
  const {
    organizationId: _organizationId,
    memberId: _memberId,
    name: _name,
    role: _role,
    agent: _agent,
    ...operator
  } = actor
  return operator
}

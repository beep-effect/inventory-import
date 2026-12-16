/**
 * The member a request acts as, and the role check every write starts with. Handlers read `CurrentActor`; they never
 * trust an id from a payload.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { AccessReason, Forbidden } from "./AccessError.errors.ts"
import { CurrentAgent } from "./Agent.context.ts"
import { AgentRun } from "./AgentRun.schema.ts"
import { Member } from "./Member.schema.ts"
import type { Role } from "./Role.schema.ts"
import type { DisplayName } from "./Text.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * What `CurrentActor` holds: the member making this request, every field of `Member` as it is.
 *
 * @category services
 */
export interface CurrentActorShape extends Member {}

/**
 * The member making this request, provided by the `Identity` middleware.
 *
 * @category services
 */
export class CurrentActor extends Context.Service<CurrentActor, CurrentActorShape>()($I.id("CurrentActor")) {}

/**
 * The operator signed in as the current person. Present only while the session is marked.
 *
 * @category services
 */
export interface ActingOperatorShape {
  readonly name: DisplayName
}

/**
 * The operator signed in as the current person, provided while the session is marked.
 *
 * @category services
 */
export class ActingOperator extends Context.Service<ActingOperator, ActingOperatorShape>()($I.id("ActingOperator")) {}

/**
 * Fails with `Forbidden` unless the current actor has at least `minimum`, and, when an agent is acting for them,
 * unless the agent's `maxRole` allows it too. Call it first in any handler that writes. The reason speaks to the
 * person ("You are a viewer …") and never names them, so it is safe in a log too. An agent refused here acts for a
 * person whose own role allows the action, so its reason tells the person they can do it themselves.
 * decision: 2026-12-01-every-failure-in-the-app-s-words-and-a-missing-chunk-offers-reload
 *
 * @category programs
 */
export const requireRole = Effect.fn("Actor.requireRole")(function* (
  minimum: Role
): Effect.fn.Return<Member, Forbidden, CurrentActor> {
  const actor = yield* CurrentActor
  if (!Member.allows(actor, minimum)) {
    return yield* Forbidden.make({
      detail: AccessReason.cases.MemberRole.make({
        role: actor.role,
        organization: actor.organizationName,
        required: minimum
      }),
      required: minimum
    })
  }
  const agent = yield* Effect.serviceOption(CurrentAgent)
  if (O.isSome(agent) && !AgentRun.allows(agent.value, minimum)) {
    return yield* Forbidden.make({
      detail: AccessReason.cases.AgentRole.make({
        agent: agent.value.agent,
        maxRole: agent.value.maxRole,
        required: minimum
      }),
      required: minimum
    })
  }
  return actor
})

/**
 * The knowledge actor a checked caller acts as. The one thing not to break: an agent acts with its run, so the model
 * caps it by the run's role, and a person acts with none.
 *
 * @packageDocumentation
 */

import type { KnowledgeCaller } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import { agentRunOf } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"

import { Actor } from "./Actor.context.ts"

/**
 * The knowledge actor a checked caller acts as: its organization, member and role, with its agent run if it is an
 * agent.
 *
 * **When to use**
 *
 * Wherever a caller already checked (a stated agent, or the system's own recheck) is sent to the knowledge model as
 * its `CurrentActor`.
 *
 * @category constructors
 */
export const actorOfCaller = (caller: KnowledgeCaller): Actor =>
  Actor.make({
    organizationId: caller.organizationId,
    memberId: caller.memberId,
    role: caller.role,
    agent: agentRunOf(caller)
  })

/**
 * An administrator closed the history of a step.
 *
 * @packageDocumentation
 */

import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { evolveOpen } from "../Ruling.rules.ts"
import { Withdrawn, WorkItemState } from "../WorkItem.state.ts"
import { Withdrawal } from "../values/Withdrawal.value.ts"

/**
 * An administrator closed the history of a step.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "PublicationWithdrawn",
  { withdrawal: Withdrawal.annotateKey({ description: "Final signed ruling." }) },
  $I.named("PublicationWithdrawn", { description: "An administrator closed the history of a step." })
) {}

/**
 * Close the history and discard all pending proposals.
 *
 * @category combinators
 */
export const evolve = evolveOpen<Event>(({ state, event, at }) => {
  if (!WorkItemState.guards.Published(state)) return state
  const withdrawal = Withdrawal.make(Struct.assign(event.withdrawal, { at }))
  return Withdrawn.make({
    ...Struct.pick(state, ["item", "organizationId", "versions", "ruled", "challenges", "lastRecordedAt"]),
    head: withdrawal.revision,
    withdrawal
  })
})

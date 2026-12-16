/**
 * An administrator closed the history of a step.
 *
 * @packageDocumentation
 */

import * as HashMap from "effect/HashMap"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { evolveOpen } from "../Ruling.rules.ts"
import { Withdrawn, WorkItemStatus } from "../WorkItem.state.ts"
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
  if (state.status !== WorkItemStatus.Enum.Published) return state
  const withdrawal = Withdrawal.make(Struct.assign(event.withdrawal, { at }))
  return Withdrawn.make({
    item: state.item,
    organizationId: state.organizationId,
    versions: state.versions,
    pending: HashMap.empty(),
    ruled: state.ruled,
    challenges: state.challenges,
    lastRecordedAt: state.lastRecordedAt,
    head: withdrawal.revision,
    withdrawal
  })
})

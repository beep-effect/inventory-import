/**
 * Scope projections to the session before grouping or paging any results.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"

import type * as Domain from "@alchemy.run/domain"

import type { OrganizationId } from "@inventory/kernel/Ids"
import { ProposalStatus } from "@inventory/knowledge-contract/values/ProposalStatus.value"

import { CurrentActor } from "../Actor/Actor.context.ts"
import type { ReviewStream } from "./ProposalRows.port.ts"
import { mayRule } from "./Separation.rules.ts"
import { NotPermitted } from "./WorkItem.rejection.ts"
import type { Published, Withdrawn } from "./WorkItem.state.ts"
import { WorkItemState } from "./WorkItem.state.ts"
import { Proposer } from "./values/Proposer.value.ts"

/**
 * Restrict private reads to a human administrator.
 *
 * @category programs
 */
export const reviewer = Effect.gen(function* () {
  const actor = yield* CurrentActor
  if (!mayRule(actor)) return yield* NotPermitted.make({})
  return actor
})

/**
 * List a member organization's proposals with the current publication head.
 *
 * @category getters
 */
export const proposalsOf = (organization: OrganizationId) => (streams: ReadonlyArray<ReviewStream>) =>
  pipe(
    streams,
    A.filter((s) => s.organizationId === organization),
    A.flatMap((s) =>
      s.proposals.pipe(
        HashMap.values,
        A.fromIterable,
        A.map((row) => ({
          ...row,
          head: s.head,
          withdrawnAt: s.withdrawnAt,
          itemWithdrawn: O.isSome(s.withdrawnAt)
        }))
      )
    )
  )

/**
 * Restrict a queue to unruled proposals of active items.
 *
 * @category getters
 */
export const pendingOf = (organization: OrganizationId) => (streams: ReadonlyArray<ReviewStream>) =>
  A.filter(proposalsOf(organization)(streams), (r) => !r.itemWithdrawn && ProposalStatus.is.Pending(r.status))

/**
 * Select the published or withdrawn histories of this organization.
 *
 * @category getters
 */
export const historiesOf = (organization: OrganizationId) => (rows: ReadonlyArray<WorkItemState>) =>
  A.filter(
    rows,
    (s): s is Published | Withdrawn => !WorkItemState.guards.Unpublished(s) && s.organizationId === organization
  )

/**
 * Identify outstanding challenges to a step's current revision.
 *
 * @category predicates
 */
export const challenged = (row: ReturnType<ReturnType<typeof pendingOf>>[number]) =>
  Proposer.guards.Recheck(row.proposal.proposer) && row.proposal.proposer.against === row.head

/**
 * Page by a stable item and row key independent of stream delivery order.
 *
 * @category getters
 */
export const pageOf =
  <T>(key: (row: T) => string) =>
  (page: Domain.Query.PageRequest) =>
  (rows: ReadonlyArray<T>): Domain.Query.Page<T> => {
    const after = O.fromUndefinedOr(page.after)
    const remaining = A.sortWith(
      A.filter(rows, (row) => !O.exists(after, (cursor) => key(row) <= cursor)),
      key,
      Order.String
    )
    const entries = A.take(remaining, page.take)
    return { entries, cursor: remaining.length > page.take ? key(A.getUnsafe(entries, page.take - 1)) : null }
  }

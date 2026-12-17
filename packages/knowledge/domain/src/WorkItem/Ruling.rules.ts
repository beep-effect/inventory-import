/**
 * Signed decisions and the publication history they update.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import type { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import type { Actor } from "../Actor/Actor.context.ts"
import { CurrentActor } from "../Actor/Actor.context.ts"
import { expectedRulingDigest } from "./Digest.rules.ts"
import { mayRule } from "./Separation.rules.ts"
import * as Refusal from "./WorkItem.rejection.ts"
import type { WorkItemState } from "./WorkItem.state.ts"
import { Published, Unpublished, WorkItemStatus } from "./WorkItem.state.ts"
import type * as Accept from "./commands/AcceptProposal.command.ts"
import type * as Reject from "./commands/RejectProposal.command.ts"
import type * as Withdraw from "./commands/WithdrawPublication.command.ts"
import type * as Accepted from "./events/ProposalAccepted.event.ts"
import type * as Rejected from "./events/ProposalRejected.event.ts"
import type { Proposal } from "./values/Proposal.value.ts"
import { RejectionOrigin } from "./values/RejectionOrigin.value.ts"
import type { Version } from "./values/Version.value.ts"

type AuthorizationFailure = Refusal.NotPermitted | Refusal.NotSigned | Refusal.WorkItemWithdrawn
type ReviewFailure =
  | AuthorizationFailure
  | Refusal.NotPending
  | Refusal.ProposalNotFound
  | Refusal.DigestChanged
  | Refusal.HeadMoved

type Review =
  | { readonly ruling: "Accept"; readonly cmd: Accept.Command }
  | { readonly ruling: "Reject"; readonly cmd: Reject.Command }
type Decision = Review | { readonly ruling: "Withdraw"; readonly cmd: Withdraw.Command }
type Context = { readonly state: WorkItemState; readonly commandId: string }

const isRuler = (actor: Actor) => (cmd: Decision["cmd"]) =>
  mayRule(actor)
  && actor.organizationId === cmd.organizationId
  && actor.memberId === cmd.ruler.memberId
  && actor.role === cmd.ruler.role
  && O.isNone(cmd.ruler.agent)

/**
 * Verify the acting administrator and the signature over this exact ruling.
 *
 * @category combinators
 */
export const authorize = Effect.fn("WorkItem.authorize")(function* ({
  state,
  cmd,
  commandId,
  ruling
}: Decision & Context): Effect.fn.Return<Version["signedWith"], AuthorizationFailure, CurrentActor> {
  const actor = yield* CurrentActor
  if (!isRuler(actor)(cmd)) return yield* Refusal.NotPermitted.make({})
  const signed = cmd.ruler.signed
  if (O.isNone(signed)) return yield* Refusal.NotSigned.make({})
  const context = { organizationId: cmd.organizationId, head: cmd.head, commandId }
  const expected = expectedRulingDigest(
    ruling === "Withdraw"
      ? { ...context, ruling, item: cmd.item }
      : { ...context, ruling, proposalId: cmd.proposalId, proposalDigest: cmd.digest }
  )
  if (!O.exists(expected, (digest) => digest === signed.value.digest)) return yield* Refusal.NotSigned.make({})
  if (state.status === WorkItemStatus.Enum.Withdrawn) return yield* Refusal.WorkItemWithdrawn.make({})
  return signed.value.keyId
})

/**
 * Read pending submissions before the first publication.
 *
 * @category getters
 */
export const unpublishedPending = ({ pending }: Pick<Unpublished, "pending">) =>
  O.isSome(pending) ? pending.value : HashMap.empty<ProposalId, Proposal>()

/**
 * Keep settled IDs even when the first submission was rejected.
 *
 * @category getters
 */
export const unpublishedRuled = ({ ruled }: Pick<Unpublished, "ruled">) =>
  O.isSome(ruled) ? ruled.value : HashSet.empty<ProposalId>()

/**
 * Read an untouched step as having no proposals or rulings. The first submission stores both collections.
 *
 * @category getters
 */
export const reviewOf = (state: WorkItemState): Pick<Published, "pending" | "ruled"> =>
  state.status === WorkItemStatus.Enum.Unpublished
    ? {
        pending: unpublishedPending({ pending: state.pending }),
        ruled: unpublishedRuled({ ruled: state.ruled })
      }
    : { pending: state.pending, ruled: state.ruled }

/**
 * Check whether a decision has already settled this submission.
 *
 * @category predicates
 */
export const wasRuled = ({ ruled, id }: { readonly ruled: Published["ruled"]; readonly id: ProposalId }) =>
  HashSet.has(ruled, id)

/**
 * Look up the submission by its stable identifier.
 *
 * @category getters
 */
export const pendingProposal = ({ pending, id }: { readonly pending: Published["pending"]; readonly id: ProposalId }) =>
  HashMap.get(pending, id)

/**
 * Forward one claim field from a submission or a pending proposal.
 *
 * @category getters
 */
export const proposalField = <P, K extends keyof P & keyof Proposal>({
  proposal,
  key
}: {
  readonly proposal: P
  readonly key: K
}): P[K] => proposal[key]

/**
 * Check the signed ruling against the pending claim and current head.
 *
 * @category combinators
 */
export const review = Effect.fn("WorkItem.review")(function* (
  input: Review & Context
): Effect.fn.Return<
  { readonly keyId: Version["signedWith"]; readonly proposal: Proposal },
  ReviewFailure,
  CurrentActor
> {
  const keyId = yield* authorize(input)
  const { state, cmd } = input
  const { pending, ruled } = reviewOf(state)
  if (wasRuled({ ruled, id: cmd.proposalId })) return yield* Refusal.NotPending.make({})
  const found = O.map(pendingProposal({ pending, id: cmd.proposalId }), (proposal) => ({
    proposal,
    digest: proposalField({ proposal, key: "digest" })
  }))
  if (O.isNone(found)) return yield* Refusal.ProposalNotFound.make({})
  const { proposal, digest } = found.value
  if (digest !== cmd.digest) return yield* Refusal.DigestChanged.make({})
  if (state.head !== cmd.head) return yield* Refusal.HeadMoved.make({})
  return { keyId, proposal }
})

/**
 * Advance the revision for a publication or withdrawal.
 *
 * @category combinators
 */
export const nextHead = (state: WorkItemState) => Revision.make(state.head + 1)

/**
 * Keep publication times monotone when the clock moves backward.
 *
 * @category combinators
 */
export const recorded = (state: WorkItemState) => (at: DateTime.Utc) =>
  O.match(state.lastRecordedAt, { onNone: () => at, onSome: (last) => DateTime.max(last, at) })

type TimedEvent<E> = {
  readonly state: WorkItemState
  readonly event: E
  readonly envelope: { readonly at: DateTime.Utc }
}

/**
 * Apply a recorded event at its envelope time while the publication is still open.
 *
 * @category combinators
 */
export const evolveOpen =
  <E>(
    apply: (input: {
      readonly state: Published | Unpublished
      readonly event: E
      readonly at: DateTime.Utc
    }) => WorkItemState
  ) =>
  ({ state, event, envelope }: TimedEvent<E>): WorkItemState =>
    state.status === WorkItemStatus.Enum.Withdrawn ? state : apply({ state, event, at: envelope.at })

type Settlement = Accepted.Event | Rejected.Event

/**
 * Read both the original single-id events and a batch of duplicate returns.
 *
 * @category getters
 */
export const settledIds = (event: Settlement): ReadonlyArray<ProposalId> => {
  if (
    "origin" in event
    && RejectionOrigin.guards.AlreadyPublished(event.origin)
    && O.isSome(event.origin.additionalProposalIds)
  )
    return [event.proposalId, ...event.origin.additionalProposalIds.value]
  return [event.proposalId]
}

/**
 * Remove every proposal covered by the ruling.
 *
 * @category combinators
 */
export const removeSettled = ({
  pending,
  ids
}: {
  readonly pending: Published["pending"]
  readonly ids: ReadonlyArray<ProposalId>
}) => HashMap.removeMany(pending, ids)

/**
 * Reserve all settled identifiers against reuse.
 *
 * @category combinators
 */
export const reserveSettled = ({
  ruled,
  ids
}: {
  readonly ruled: Published["ruled"]
  readonly ids: ReadonlyArray<ProposalId>
}) => HashSet.union(ruled, HashSet.fromIterable(ids))

/**
 * Remove the reviewed proposal and reserve its identifier permanently.
 *
 * @category combinators
 */
export const settle = ({
  state,
  event
}: {
  readonly state: WorkItemState
  readonly event: Settlement
}): WorkItemState => {
  const ids = settledIds(event)
  if (state.status === WorkItemStatus.Enum.Withdrawn) return state
  const collections = reviewOf(state)
  const pending = removeSettled({ pending: collections.pending, ids })
  const ruled = reserveSettled({ ruled: collections.ruled, ids })
  return state.status === WorkItemStatus.Enum.Published
    ? Published.make(Struct.assign(state, { pending, ruled }))
    : Unpublished.make(Struct.assign(state, { pending: O.some(pending), ruled: O.some(ruled) }))
}

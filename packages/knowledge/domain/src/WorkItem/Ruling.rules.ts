/**
 * Signed decisions and the publication history they update.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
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
import { matchesRulingDigest } from "./Digest.rules.ts"
import { mayRule } from "./Separation.rules.ts"
import * as Refusal from "./WorkItem.rejection.ts"
import { Published, Unpublished, WorkItemState } from "./WorkItem.state.ts"
import type * as Accept from "./commands/AcceptProposal.command.ts"
import type * as Reject from "./commands/RejectProposal.command.ts"
import type * as Withdraw from "./commands/WithdrawPublication.command.ts"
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

type Decision = Accept.Command | Reject.Command | Withdraw.Command
const isRuler = (actor: Actor) => (cmd: Decision) =>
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
  commandId
}: {
  readonly state: WorkItemState
  readonly cmd: Decision
  readonly commandId: string
}): Effect.fn.Return<Version["signedWith"], AuthorizationFailure, CurrentActor> {
  const actor = yield* CurrentActor
  if (!isRuler(actor)(cmd)) return yield* Refusal.NotPermitted.make({})
  const signed = cmd.ruler.signed
  if (O.isNone(signed)) return yield* Refusal.NotSigned.make({})
  const context = { organizationId: cmd.organizationId, head: cmd.head, commandId }
  if (
    !matchesRulingDigest({
      digest: signed.value.digest,
      decision:
        "digest" in cmd
          ? {
              ...context,
              ruling: "returnReason" in cmd ? "Reject" : "Accept",
              proposalId: cmd.proposalId,
              proposalDigest: cmd.digest
            }
          : { ...context, ruling: "Withdraw", item: cmd.item }
    })
  )
    return yield* Refusal.NotSigned.make({})
  if (WorkItemState.guards.Withdrawn(state)) return yield* Refusal.WorkItemWithdrawn.make({})
  return signed.value.keyId
})

/**
 * Check whether a decision has already settled this submission.
 *
 * @category predicates
 */
export const wasRuled = ({ ruled, id }: { readonly ruled: WorkItemState["ruled"]; readonly id: ProposalId }) =>
  HashSet.has(ruled, id)

/**
 * Look up the submission by its stable identifier.
 *
 * @category getters
 */
export const pendingProposal = ({
  pending,
  id
}: {
  readonly pending: WorkItemState["pending"]
  readonly id: ProposalId
}) => HashMap.get(pending, id)

/**
 * Select one field from a proposal retrieved from the pending map.
 *
 * @category getters
 */
export const proposalField = <K extends keyof Proposal>({
  proposal,
  key
}: {
  readonly proposal: Proposal
  readonly key: K
}): Proposal[K] => proposal[key]

/**
 * Check the signed ruling against the pending claim and current head.
 *
 * @category combinators
 */
export const review = Effect.fn("WorkItem.review")(function* ({
  state,
  cmd,
  commandId
}: {
  readonly state: WorkItemState
  readonly cmd: Accept.Command | Reject.Command
  readonly commandId: string
}): Effect.fn.Return<
  { readonly keyId: Version["signedWith"]; readonly proposal: Proposal },
  ReviewFailure,
  CurrentActor
> {
  const keyId = yield* authorize({ state, cmd, commandId })
  if (wasRuled({ ruled: state.ruled, id: cmd.proposalId })) return yield* Refusal.NotPending.make({})
  const proposal = yield* O.match(pendingProposal({ pending: state.pending, id: cmd.proposalId }), {
    onNone: () => Effect.fail(Refusal.ProposalNotFound.make({})),
    onSome: (found) => Effect.succeed(found)
  })
  const digest = proposalField({ proposal, key: "digest" })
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
    WorkItemState.guards.Withdrawn(state) ? state : apply({ state, event, at: envelope.at })

type Settlement = { readonly proposalId: ProposalId; readonly origin?: RejectionOrigin }

/**
 * Read both the original single-id events and a batch of duplicate returns.
 *
 * @category getters
 */
export const settledIds = (event: Settlement): ReadonlyArray<ProposalId> => {
  if (
    event.origin !== undefined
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
  readonly pending: WorkItemState["pending"]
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
  readonly ruled: WorkItemState["ruled"]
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
  if (WorkItemState.guards.Withdrawn(state)) return state
  const update = {
    pending: removeSettled({ pending: state.pending, ids }),
    ruled: reserveSettled({ ruled: state.ruled, ids })
  }
  return WorkItemState.guards.Published(state)
    ? Published.make(Struct.assign(state, update))
    : Unpublished.make(Struct.assign(state, update))
}

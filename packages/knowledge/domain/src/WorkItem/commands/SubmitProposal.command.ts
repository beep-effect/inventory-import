/**
 * Submit evidence for a claim about a numbered step.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { OrganizationId } from "@inventory/kernel/Ids"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"

import type { Actor } from "../../Actor/Actor.context.ts"
import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import {
  allHold,
  canRefute,
  currentClaim,
  eligibleClearance,
  hasProbes,
  startsTooEarly,
  targetsBlocker
} from "../Correction.rules.ts"
import { matchesDependency } from "../Dependency.rules.ts"
import { validatedProposalDigest } from "../Digest.rules.ts"
import { proposalField, reviewOf } from "../Ruling.rules.ts"
import { mayPropose, mayRule } from "../Separation.rules.ts"
import * as Rejection from "../WorkItem.rejection.ts"
import type { Published, WorkItemState } from "../WorkItem.state.ts"
import { WorkItemStatus } from "../WorkItem.state.ts"
import * as ProposalSubmitted from "../events/ProposalSubmitted.event.ts"
import { Proposal } from "../values/Proposal.value.ts"
import { Proposer } from "../values/Proposer.value.ts"

/**
 * Submit evidence for a claim about a numbered step.
 *
 * @category models
 */
export class Command extends Domain.Command(
  "SubmitProposal",
  {
    middleware: [Session],
    input: {
      organizationId: OrganizationId.annotateKey({ description: "Organization owning the step." }),
      ...Struct.omit(Proposal.fields, ["digest", "submittedAt"])
    },
    events: [ProposalSubmitted.Event],
    rejects: [
      Rejection.NotPermitted,
      Rejection.WorkItemWithdrawn,
      Rejection.HeadMoved,
      Rejection.ProposalIdTaken,
      Rejection.NothingToCorrect,
      Rejection.CorrectionMissing,
      Rejection.StartsTooEarly,
      Rejection.StartsInTheFuture,
      Rejection.RefutesUnknownVersion,
      Rejection.NeedsProbe,
      Rejection.ProbeNotForThisBlocker,
      Rejection.ProbeDoesNotHold,
      Rejection.AlreadyChallenged
    ],
    reply: {
      proposalId: ProposalId.annotateKey({ description: "Submitted identifier." }),
      digest: Digest.annotateKey({ description: "Canonical claim digest." })
    }
  },
  $I.named("SubmitProposal", { description: "Submit evidence for a claim about a numbered step." })
) {}

type Submission = { readonly state: WorkItemState; readonly cmd: Command }
type CurrentClaim = O.Option<Published["versions"][number]>
type SubmissionFailure = InstanceType<(typeof Command.rejects)[number]>

const represents = (actor: Actor) => (who: Proposer) =>
  Proposer.isAnyOf(["Recheck"])(who)
    ? actor.memberId === "system" && O.exists(actor.agent, (run) => run.agent === "Recheck" && run.maxRole === "editor")
    : actor.memberId === who.memberId &&
      (Proposer.isAnyOf(["Agent"])(who)
        ? O.exists(actor.agent, (run) => run.agent === who.agent)
        : O.isNone(actor.agent))

const canSubmit = (actor: Actor) => (cmd: Command) =>
  actor.organizationId === cmd.organizationId && mayPropose(actor) && represents(actor)(cmd.proposer)

/**
 * Neither pending nor settled proposal identifiers may be reused.
 *
 * @category predicates
 */
export const proposalIdTaken = ({
  pending,
  ruled,
  id
}: Pick<Published, "pending" | "ruled"> & { readonly id: ProposalId }) =>
  HashMap.has(pending, id) || HashSet.has(ruled, id)

const checkSubmission = Effect.fn("WorkItem.checkSubmission")(function* ({
  state,
  cmd
}: Submission): Effect.fn.Return<void, SubmissionFailure, CurrentActor> {
  const actor = yield* CurrentActor
  if (!canSubmit(actor)(cmd)) return yield* Rejection.NotPermitted.make({})
  if (state.status === WorkItemStatus.Enum.Withdrawn) return yield* Rejection.WorkItemWithdrawn.make({})
  if (cmd.head !== state.head) return yield* Rejection.HeadMoved.make({})
  if (proposalIdTaken({ ...reviewOf(state), id: cmd.proposalId })) return yield* Rejection.ProposalIdTaken.make({})
})

const checkCorrection = Effect.fn("WorkItem.checkCorrection")(function* ({
  state,
  cmd
}: Submission): Effect.fn.Return<CurrentClaim, SubmissionFailure> {
  if (state.status !== WorkItemStatus.Enum.Published) {
    if (O.isSome(cmd.correction)) return yield* Rejection.NothingToCorrect.make({})
    return O.none()
  }
  if (O.isNone(cmd.correction)) return yield* Rejection.CorrectionMissing.make({})
  const current = currentClaim(state.versions)
  const change = cmd.correction.value
  if (Correction.guards.Changed(change)) {
    if (startsTooEarly({ current, start: cmd.validFrom })) return yield* Rejection.StartsTooEarly.make({})
  } else if (!canRefute({ versions: state.versions, revision: change.refutes }))
    return yield* Rejection.RefutesUnknownVersion.make({})
  return current
})

const requiresProbe = (cmd: Command) =>
  !Proposer.isAnyOf(["Person"])(cmd.proposer) &&
  (cmd.state === BlockerState.Enum.Cleared || O.exists(cmd.correction, Correction.guards.Refuted))

const checkClearance = Effect.fn("WorkItem.checkClearance")(function* ({
  state,
  cmd
}: Submission): Effect.fn.Return<void, SubmissionFailure, CurrentActor> {
  const actor = yield* CurrentActor
  if (!eligibleClearance({ state, claim: cmd, reviewer: mayRule(actor) ? O.some(actor.memberId) : O.none() })) {
    if (Proposer.isAnyOf(["Person"])(cmd.proposer)) return yield* Rejection.NotPermitted.make({})
    return yield* Rejection.ProbeNotForThisBlocker.make({})
  }
})

const checkProbes = Effect.fn("WorkItem.checkProbes")(function* ({
  state,
  cmd,
  current
}: {
  readonly cmd: Command
  readonly current: CurrentClaim
  readonly state: WorkItemState
}): Effect.fn.Return<void, SubmissionFailure, CurrentActor> {
  if (requiresProbe(cmd) && !hasProbes(cmd.probes)) return yield* Rejection.NeedsProbe.make({})
  if (
    cmd.state === BlockerState.Enum.Cleared &&
    hasProbes(cmd.probes) &&
    !targetsBlocker({ current, probes: cmd.probes })
  )
    return yield* Rejection.ProbeNotForThisBlocker.make({})
  yield* checkClearance({ state, cmd })
  if (!allHold(cmd.probes)) return yield* Rejection.ProbeDoesNotHold.make({})
})

type ChallengedClaim = Pick<Command, "state" | "support" | "reason">

const reversesClaim = (cmd: ChallengedClaim) => (who: Proposer.Recheck) => (v: Published["versions"][number]) => {
  if (v.state === BlockerState.Enum.Cleared)
    return (
      cmd.state === BlockerState.Enum.Blocked &&
      who.result.answer === "Fails" &&
      A.some(v.probes, (p) => Eq.equals(p.probe, who.result.probe))
    )
  return (
    cmd.state === BlockerState.Enum.Cleared &&
    who.result.answer === "Holds" &&
    matchesDependency(v.reason)(who.result.probe)
  )
}

/**
 * A recheck must contradict the exact claim still in force.
 *
 * @category predicates
 */
export const challengesCurrent = ({
  current,
  cmd,
  who
}: {
  readonly current: CurrentClaim
  readonly cmd: ChallengedClaim
  readonly who: Proposer.Recheck
}): boolean =>
  O.exists(
    current,
    (v) =>
      v.revision === who.against &&
      Eq.equals(v.support, cmd.support) &&
      Eq.equals(v.reason, cmd.reason) &&
      reversesClaim(cmd)(who)(v)
  )

/**
 * Remember a recheck even after the reviewer settles its proposal.
 *
 * @category predicates
 */
export const alreadyChallenged = ({
  challenges,
  who
}: {
  readonly challenges: WorkItemState["challenges"]
  readonly who: Proposer.Recheck
}): boolean =>
  A.some(
    challenges,
    (c) =>
      c.against === who.against && Eq.equals(c.result.probe, who.result.probe) && c.result.answer === who.result.answer
  )

/**
 * Check authority, history and evidence before recording the submitted claim.
 *
 * @category combinators
 */
export const decide = Effect.fn("WorkItem.SubmitProposal")(function* ({
  state,
  cmd,
  now
}: {
  readonly state: WorkItemState
  readonly cmd: Command
  readonly now: DateTime.Utc
}): Effect.fn.Return<ReadonlyArray<ProposalSubmitted.Event>, SubmissionFailure, CurrentActor> {
  yield* checkSubmission({ state, cmd })
  if (DateTime.isGreaterThan(cmd.validFrom, now)) return yield* Rejection.StartsInTheFuture.make({})
  const current = yield* checkCorrection({ state, cmd })
  yield* checkProbes({ state, cmd, current })
  const who = cmd.proposer
  if (Proposer.isAnyOf(["Recheck"])(who)) {
    if (alreadyChallenged({ challenges: state.challenges, who })) return yield* Rejection.AlreadyChallenged.make({})
    if (!O.exists(cmd.correction, Correction.guards.Changed)) return yield* Rejection.ProbeNotForThisBlocker.make({})
    const claim = { state: cmd.state, support: cmd.support, reason: proposalField({ proposal: cmd, key: "reason" }) }
    if (!challengesCurrent({ current, cmd: claim, who })) return yield* Rejection.ProbeNotForThisBlocker.make({})
  }
  const digest = validatedProposalDigest(cmd)
  const proposal = Proposal.make({
    item: cmd.item,
    proposalId: cmd.proposalId,
    state: cmd.state,
    reason: proposalField({ proposal: cmd, key: "reason" }),
    validFrom: cmd.validFrom,
    correction: cmd.correction,
    support: cmd.support,
    probes: cmd.probes,
    proposer: cmd.proposer,
    head: cmd.head,
    note: proposalField({ proposal: cmd, key: "note" }),
    digest,
    submittedAt: now
  })
  return [ProposalSubmitted.Event.make({ organizationId: cmd.organizationId, proposal })]
})

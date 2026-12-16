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
import { Invariant } from "@inventory/kernel/Invariant"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"

import type { Actor } from "../../Actor/Actor.context.ts"
import { CurrentActor } from "../../Actor/Actor.context.ts"
import { Session } from "../../Actor/Session.middleware.ts"
import { $I } from "../../internal/identity.ts"
import { latestClaim, unrefuted } from "../Correction.rules.ts"
import { proposalDigest } from "../Digest.rules.ts"
import { mayPropose } from "../Separation.rules.ts"
import * as Rejection from "../WorkItem.rejection.ts"
import type { Published } from "../WorkItem.state.ts"
import { WorkItemState } from "../WorkItem.state.ts"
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

const matches = (reason: Reason): ((probe: Probe) => boolean) => {
  if (Reason.guards.WaitsOnPullRequest(reason))
    return (probe) => Probe.guards.PullRequestState(probe) && probe.number === reason.number && probe.is === "Merged"
  if (Reason.guards.WaitsOnGoal(reason) || Reason.guards.WaitsOnStep(reason))
    return (probe) => Probe.guards.GoalDone(probe) && probe.goal === reason.goal
  if (Reason.guards.WaitsOnDecision(reason))
    return (probe) => Probe.guards.DecisionAnswered(probe) && probe.decision === reason.decision
  if (Reason.guards.CheckFailing(reason))
    return (probe) => Probe.guards.CheckConclusion(probe) && probe.check === reason.check && probe.is === "Success"
  return () => false
}

type Submission = { readonly state: WorkItemState; readonly cmd: Command }
type CurrentClaim = O.Option<Published["versions"][number]>
type SubmissionFailure = InstanceType<(typeof Command.rejects)[number]>

const represents = (actor: Actor) => (who: Proposer) =>
  Proposer.guards.Recheck(who)
    ? actor.memberId === "system" && O.exists(actor.agent, (run) => run.agent === "Recheck" && run.maxRole === "editor")
    : actor.memberId === who.memberId &&
      (Proposer.guards.Agent(who) ? O.exists(actor.agent, (run) => run.agent === who.agent) : O.isNone(actor.agent))

const canSubmit = (actor: Actor) => (cmd: Command) =>
  actor.organizationId === cmd.organizationId && mayPropose(actor) && represents(actor)(cmd.proposer)

const checkSubmission = Effect.fn("WorkItem.checkSubmission")(function* ({
  state,
  cmd
}: Submission): Effect.fn.Return<void, SubmissionFailure, CurrentActor> {
  const actor = yield* CurrentActor
  if (!canSubmit(actor)(cmd)) return yield* Rejection.NotPermitted.make({})
  if (WorkItemState.guards.Withdrawn(state)) return yield* Rejection.WorkItemWithdrawn.make({})
  if (cmd.head !== state.head) return yield* Rejection.HeadMoved.make({})
  if (HashMap.has(state.pending, cmd.proposalId) || HashSet.has(state.ruled, cmd.proposalId))
    return yield* Rejection.ProposalIdTaken.make({})
})

const checkCorrection = Effect.fn("WorkItem.checkCorrection")(function* ({
  state,
  cmd
}: Submission): Effect.fn.Return<CurrentClaim, SubmissionFailure> {
  if (!WorkItemState.guards.Published(state)) {
    if (O.isSome(cmd.correction)) return yield* Rejection.NothingToCorrect.make({})
    return O.none()
  }
  if (O.isNone(cmd.correction)) return yield* Rejection.CorrectionMissing.make({})
  const live = unrefuted(state.versions)
  const current: CurrentClaim = A.match(live, {
    onEmpty: () => O.none(),
    onNonEmpty: (versions) => O.some(latestClaim(versions))
  })
  const change = cmd.correction.value
  if (Correction.guards.Changed(change)) {
    if (O.exists(current, (v) => DateTime.isLessThanOrEqualTo(cmd.validFrom, v.validFrom)))
      return yield* Rejection.StartsTooEarly.make({})
  } else if (!A.some(live, (v) => v.revision === change.refutes)) return yield* Rejection.RefutesUnknownVersion.make({})
  return current
})

const requiresProbe = (cmd: Command) =>
  !Proposer.guards.Person(cmd.proposer) &&
  (BlockerState.is.Cleared(cmd.state) || O.exists(cmd.correction, Correction.guards.Refuted))

const checkProbes = Effect.fn("WorkItem.checkProbes")(function* ({
  cmd,
  current
}: {
  readonly cmd: Command
  readonly current: CurrentClaim
}): Effect.fn.Return<void, SubmissionFailure> {
  if (requiresProbe(cmd) && A.isReadonlyArrayEmpty(cmd.probes)) return yield* Rejection.NeedsProbe.make({})
  if (
    BlockerState.is.Cleared(cmd.state) &&
    A.isReadonlyArrayNonEmpty(cmd.probes) &&
    O.exists(current, (v) => BlockerState.is.Blocked(v.state) && !A.some(cmd.probes, (p) => matches(v.reason)(p.probe)))
  )
    return yield* Rejection.ProbeNotForThisBlocker.make({})
  if (A.some(cmd.probes, (p) => p.answer !== "Holds")) return yield* Rejection.ProbeDoesNotHold.make({})
})

const reversesClaim = (cmd: Command) => (who: Proposer.Recheck) => (v: Published["versions"][number]) => {
  if (BlockerState.is.Cleared(v.state))
    return (
      BlockerState.is.Blocked(cmd.state) &&
      who.result.answer === "Fails" &&
      A.some(v.probes, (p) => Eq.equals(p.probe, who.result.probe))
    )
  return BlockerState.is.Cleared(cmd.state) && who.result.answer === "Holds" && matches(v.reason)(who.result.probe)
}

const challengesClaim = (cmd: Command) => (who: Proposer.Recheck) => (v: Published["versions"][number]) => {
  if (v.revision !== who.against || !Eq.equals(v.support, cmd.support) || !Eq.equals(v.reason, cmd.reason)) return false
  if (!O.exists(cmd.correction, Correction.guards.Changed)) return false
  return reversesClaim(cmd)(who)(v)
}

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
  yield* checkProbes({ cmd, current })
  const who = cmd.proposer
  if (Proposer.guards.Recheck(who)) {
    if (
      A.some(
        state.challenges,
        (c) =>
          c.against === who.against &&
          Eq.equals(c.result.probe, who.result.probe) &&
          c.result.answer === who.result.answer
      )
    )
      return yield* Rejection.AlreadyChallenged.make({})
    if (!O.exists(current, challengesClaim(cmd)(who))) return yield* Rejection.ProbeNotForThisBlocker.make({})
  }
  const digest = yield* Effect.fromResult(proposalDigest(cmd)).pipe(
    Effect.catch((error) =>
      Effect.die(Invariant.make({ message: `Cannot fingerprint the validated proposal: ${error._tag}` }))
    )
  )
  const proposal = Proposal.make({
    ...Struct.pick(cmd, [
      "item",
      "proposalId",
      "state",
      "reason",
      "validFrom",
      "correction",
      "support",
      "probes",
      "proposer",
      "head",
      "note"
    ]),
    digest,
    submittedAt: now
  })
  return [ProposalSubmitted.Event.make({ organizationId: cmd.organizationId, proposal })]
})

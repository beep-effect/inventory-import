/**
 * One publication stream per organization and numbered goal step.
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
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"

import type { Actor } from "../Actor/Actor.context.ts"
import { CurrentActor } from "../Actor/Actor.context.ts"
import { $I } from "../internal/identity.ts"
import { latestClaim, unrefuted } from "./Correction.rules.ts"
import { proposalDigest, rulingDigest } from "./Digest.rules.ts"
import { mayPropose, mayRule } from "./Separation.rules.ts"
import * as Refusal from "./WorkItem.rejection.ts"
import { Published, Unpublished, Withdrawn, WorkItemState } from "./WorkItem.state.ts"
import * as Accept from "./commands/AcceptProposal.command.ts"
import * as Reject from "./commands/RejectProposal.command.ts"
import * as Submit from "./commands/SubmitProposal.command.ts"
import * as Withdraw from "./commands/WithdrawPublication.command.ts"
import * as Accepted from "./events/ProposalAccepted.event.ts"
import * as Rejected from "./events/ProposalRejected.event.ts"
import * as Submitted from "./events/ProposalSubmitted.event.ts"
import * as PublishedEvent from "./events/PublicationVersionPublished.event.ts"
import * as WithdrawnEvent from "./events/PublicationWithdrawn.event.ts"
import { Proposal } from "./values/Proposal.value.ts"
import { Proposer } from "./values/Proposer.value.ts"
import { Version } from "./values/Version.value.ts"
import { Withdrawal } from "./values/Withdrawal.value.ts"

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

type RefusedBy<C extends Domain.Command.Any> = InstanceType<C["rejects"][number]>
type DecisionContext = { readonly commandId: string; readonly now: DateTime.Utc }
type AuthorizationFailure = Refusal.NotPermitted | Refusal.NotSigned | Refusal.WorkItemWithdrawn
type ReviewFailure =
  | AuthorizationFailure
  | Refusal.NotPending
  | Refusal.ProposalNotFound
  | Refusal.DigestChanged
  | Refusal.HeadMoved

type Submission = { readonly state: WorkItemState; readonly cmd: Submit.Command }
type CurrentClaim = O.Option<Published["versions"][number]>
type SubmissionFailure = RefusedBy<typeof Submit.Command>

const represents = (actor: Actor) => (who: Proposer) =>
  Proposer.guards.Recheck(who)
    ? actor.memberId === "system" && O.exists(actor.agent, (run) => run.agent === "Recheck" && run.maxRole === "editor")
    : actor.memberId === who.memberId &&
      (Proposer.guards.Agent(who) ? O.exists(actor.agent, (run) => run.agent === who.agent) : O.isNone(actor.agent))

const canSubmit = (actor: Actor) => (cmd: Submit.Command) =>
  actor.organizationId === cmd.organizationId && mayPropose(actor) && represents(actor)(cmd.proposer)

const checkSubmission = Effect.fn("WorkItem.checkSubmission")(function* ({
  state,
  cmd
}: Submission): Effect.fn.Return<void, SubmissionFailure, CurrentActor> {
  const actor = yield* CurrentActor
  if (!canSubmit(actor)(cmd)) return yield* Refusal.NotPermitted.make({})
  if (WorkItemState.guards.Withdrawn(state)) return yield* Refusal.WorkItemWithdrawn.make({})
  if (cmd.head !== state.head) return yield* Refusal.HeadMoved.make({})
  if (HashMap.has(state.pending, cmd.proposalId) || HashSet.has(state.ruled, cmd.proposalId))
    return yield* Refusal.ProposalIdTaken.make({})
})

const checkCorrection = Effect.fn("WorkItem.checkCorrection")(function* ({
  state,
  cmd
}: Submission): Effect.fn.Return<CurrentClaim, SubmissionFailure> {
  if (!WorkItemState.guards.Published(state)) {
    if (O.isSome(cmd.correction)) return yield* Refusal.NothingToCorrect.make({})
    return O.none()
  }
  if (O.isNone(cmd.correction)) return yield* Refusal.CorrectionMissing.make({})
  const live = unrefuted(state.versions)
  const current: CurrentClaim = A.match(live, {
    onEmpty: () => O.none(),
    onNonEmpty: (versions) => O.some(latestClaim(versions))
  })
  const change = cmd.correction.value
  if (Correction.guards.Changed(change)) {
    if (O.exists(current, (v) => DateTime.isLessThanOrEqualTo(cmd.validFrom, v.validFrom)))
      return yield* Refusal.StartsTooEarly.make({})
  } else if (!A.some(live, (v) => v.revision === change.refutes)) return yield* Refusal.RefutesUnknownVersion.make({})
  return current
})

const requiresProbe = (cmd: Submit.Command) =>
  !Proposer.guards.Person(cmd.proposer) &&
  (cmd.state === "Cleared" || O.exists(cmd.correction, Correction.guards.Refuted))

const checkProbes = Effect.fn("WorkItem.checkProbes")(function* ({
  cmd,
  current
}: {
  readonly cmd: Submit.Command
  readonly current: CurrentClaim
}): Effect.fn.Return<void, SubmissionFailure> {
  if (requiresProbe(cmd) && A.isReadonlyArrayEmpty(cmd.probes)) return yield* Refusal.NeedsProbe.make({})
  if (
    cmd.state === "Cleared" &&
    A.isReadonlyArrayNonEmpty(cmd.probes) &&
    O.exists(current, (v) => v.state === "Blocked" && !A.some(cmd.probes, (p) => matches(v.reason)(p.probe)))
  )
    return yield* Refusal.ProbeNotForThisBlocker.make({})
  if (A.some(cmd.probes, (p) => p.answer !== "Holds")) return yield* Refusal.ProbeDoesNotHold.make({})
})

const reversesClaim = (cmd: Submit.Command) => (who: Proposer.Recheck) => (v: Published["versions"][number]) => {
  if (v.state === "Cleared")
    return (
      cmd.state === "Blocked" &&
      who.result.answer === "Fails" &&
      A.some(v.probes, (p) => Eq.equals(p.probe, who.result.probe))
    )
  return cmd.state === "Cleared" && who.result.answer === "Holds" && matches(v.reason)(who.result.probe)
}

const challengesClaim = (cmd: Submit.Command) => (who: Proposer.Recheck) => (v: Published["versions"][number]) => {
  if (v.revision !== who.against || !Eq.equals(v.support, cmd.support) || !Eq.equals(v.reason, cmd.reason)) return false
  if (!O.exists(cmd.correction, Correction.guards.Changed)) return false
  return reversesClaim(cmd)(who)(v)
}

const submit = Effect.fn("WorkItem.SubmitProposal")(function* ({
  state,
  cmd,
  now
}: {
  readonly state: WorkItemState
  readonly cmd: Submit.Command
  readonly now: DateTime.Utc
}): Effect.fn.Return<ReadonlyArray<Submitted.Event>, RefusedBy<typeof Submit.Command>, CurrentActor> {
  yield* checkSubmission({ state, cmd })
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
      return yield* Refusal.AlreadyChallenged.make({})
    if (!O.exists(current, challengesClaim(cmd)(who))) return yield* Refusal.ProbeNotForThisBlocker.make({})
  }
  const digest = yield* Effect.fromResult(proposalDigest(cmd)).pipe(Effect.orDie)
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
  return [Submitted.Event.make({ organizationId: cmd.organizationId, proposal })]
})

type Decision = Accept.Command | Reject.Command | Withdraw.Command
const isRuler = (actor: Actor) => (cmd: Decision) =>
  mayRule(actor) &&
  actor.organizationId === cmd.organizationId &&
  actor.memberId === cmd.ruler.memberId &&
  actor.role === cmd.ruler.role &&
  O.isNone(cmd.ruler.agent)

const authorize = Effect.fn("WorkItem.authorize")(function* ({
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
  const digest = yield* Effect.fromResult(
    rulingDigest(
      "digest" in cmd
        ? { ...context, ruling: "returnReason" in cmd ? "Reject" : "Accept", proposalDigest: cmd.digest }
        : { ...context, ruling: "Withdraw", item: cmd.item }
    )
  ).pipe(Effect.mapError(() => Refusal.NotSigned.make({})))
  if (signed.value.digest !== digest) return yield* Refusal.NotSigned.make({})
  if (WorkItemState.guards.Withdrawn(state)) return yield* Refusal.WorkItemWithdrawn.make({})
  return signed.value.keyId
})

const review = Effect.fn("WorkItem.review")(function* ({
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
  if (HashSet.has(state.ruled, cmd.proposalId)) return yield* Refusal.NotPending.make({})
  const found = HashMap.get(state.pending, cmd.proposalId)
  if (O.isNone(found)) return yield* Refusal.ProposalNotFound.make({})
  if (found.value.digest !== cmd.digest) return yield* Refusal.DigestChanged.make({})
  if (state.head !== cmd.head) return yield* Refusal.HeadMoved.make({})
  return { keyId, proposal: found.value }
})

const nextHead = (state: WorkItemState) => Revision.make(state.head + 1)
const recorded = (state: WorkItemState) => (at: DateTime.Utc) =>
  O.match(state.lastRecordedAt, { onNone: () => at, onSome: (last) => DateTime.max(last, at) })
const settle = (state: WorkItemState) => (event: Accepted.Event | Rejected.Event) => {
  if (WorkItemState.guards.Withdrawn(state)) return state
  const update = {
    pending: HashMap.remove(state.pending, event.proposalId),
    ruled: HashSet.add(state.ruled, event.proposalId)
  }
  return WorkItemState.guards.Published(state)
    ? Published.make(Struct.assign(state, update))
    : Unpublished.make(Struct.assign(state, update))
}

/**
 * Review and publish claims about one numbered step.
 *
 * Each organization keeps its own history with the envelope time of each committed event.
 *
 * @category models
 */
export class WorkItem extends Domain.Aggregate(
  "WorkItem",
  {
    id: S.String,
    state: WorkItemState,
    initial: Unpublished.make({}),
    commands: [Submit.Command, Accept.Command, Reject.Command, Withdraw.Command],
    keyOf: (cmd) => `${cmd.organizationId}/${cmd.item}`,
    decide: {
      SubmitProposal: (state, cmd, ctx) => submit({ state, cmd, now: ctx.now }),
      AcceptProposal: Effect.fnUntraced(function* (
        state: WorkItemState,
        cmd: Accept.Command,
        ctx: DecisionContext
      ): Effect.fn.Return<
        ReadonlyArray<Accepted.Event | PublishedEvent.Event>,
        RefusedBy<typeof Accept.Command>,
        CurrentActor
      > {
        const { keyId, proposal } = yield* review({ state, cmd, commandId: ctx.commandId })
        if (
          A.some(
            cmd.probes,
            (p) => p.answer !== "Holds" || !A.some(proposal.probes, (original) => Eq.equals(p.probe, original.probe))
          ) ||
          !A.every(proposal.probes, (p) => A.some(cmd.probes, (q) => Eq.equals(p.probe, q.probe)))
        )
          return yield* Refusal.ProbeDoesNotHold.make({})
        const version = Version.make({
          ...Struct.pick(proposal, ["proposalId", "state", "reason", "validFrom", "correction", "support", "proposer"]),
          probes: cmd.probes,
          revision: nextHead(state),
          recordedAt: recorded(state)(ctx.now),
          ruledBy: cmd.ruler.memberId,
          signedWith: keyId
        })
        return [
          Accepted.Event.make(Struct.pick(cmd, ["proposalId", "ruler", "openedAt"])),
          PublishedEvent.Event.make({ organizationId: cmd.organizationId, item: cmd.item, version })
        ]
      }),
      RejectProposal: Effect.fnUntraced(function* (
        state: WorkItemState,
        cmd: Reject.Command,
        ctx: DecisionContext
      ): Effect.fn.Return<ReadonlyArray<Rejected.Event>, RefusedBy<typeof Reject.Command>, CurrentActor> {
        yield* review({ state, cmd, commandId: ctx.commandId })
        return [Rejected.Event.make(Struct.pick(cmd, ["proposalId", "ruler", "openedAt", "returnReason"]))]
      }),
      WithdrawPublication: Effect.fnUntraced(function* (
        state: WorkItemState,
        cmd: Withdraw.Command,
        ctx: DecisionContext
      ): Effect.fn.Return<ReadonlyArray<WithdrawnEvent.Event>, RefusedBy<typeof Withdraw.Command>, CurrentActor> {
        const keyId = yield* authorize({ state, cmd, commandId: ctx.commandId })
        if (WorkItemState.guards.Unpublished(state)) return yield* Refusal.NothingPublished.make({})
        if (state.head !== cmd.head) return yield* Refusal.HeadMoved.make({})
        const withdrawal = Withdrawal.make({
          revision: nextHead(state),
          at: ctx.now,
          ruledBy: cmd.ruler.memberId,
          signedWith: keyId,
          openedAt: cmd.openedAt
        })
        return [WithdrawnEvent.Event.make({ withdrawal })]
      })
    },
    evolve: {
      ProposalSubmitted: (state, event, envelope) => {
        if (WorkItemState.guards.Withdrawn(state)) return state
        const proposal = Proposal.make(Struct.assign(event.proposal, { submittedAt: envelope.at }))
        const challenges = Proposer.guards.Recheck(proposal.proposer)
          ? A.append(state.challenges, proposal.proposer)
          : state.challenges
        const update = { pending: HashMap.set(state.pending, proposal.proposalId, proposal), challenges }
        return WorkItemState.guards.Published(state)
          ? Published.make(Struct.assign(state, update))
          : Unpublished.make(
              Struct.assign(state, {
                ...update,
                organizationId: O.some(event.organizationId),
                item: O.some(proposal.item)
              })
            )
      },
      ProposalAccepted: (state, event) => settle(state)(event),
      ProposalRejected: (state, event) => settle(state)(event),
      PublicationVersionPublished: (state, event, envelope) => {
        if (WorkItemState.guards.Withdrawn(state)) return state
        const recordedAt = recorded(state)(envelope.at)
        const version = Version.make(Struct.assign(event.version, { recordedAt }))
        return Published.make({
          organizationId: event.organizationId,
          item: event.item,
          head: version.revision,
          pending: state.pending,
          ruled: state.ruled,
          challenges: state.challenges,
          lastRecordedAt: O.some(recordedAt),
          versions: WorkItemState.guards.Published(state) ? A.append(state.versions, version) : [version]
        })
      },
      PublicationWithdrawn: (state, event, envelope) => {
        if (!WorkItemState.guards.Published(state)) return state
        const withdrawal = Withdrawal.make(Struct.assign(event.withdrawal, { at: envelope.at }))
        return Withdrawn.make({
          ...Struct.pick(state, ["item", "organizationId", "versions", "ruled", "challenges", "lastRecordedAt"]),
          head: withdrawal.revision,
          withdrawal
        })
      }
    },
    reply: {
      SubmitProposal: (_state, events) => {
        // Each successful submission commits exactly one ProposalSubmitted.
        const submitted = A.getUnsafe(
          A.filter(events, (event) => "proposal" in event),
          0
        )
        return Struct.pick(submitted.proposal, ["proposalId", "digest"])
      },
      AcceptProposal: (state) => ({ head: state.head }),
      RejectProposal: (state) => ({ head: state.head }),
      WithdrawPublication: (state) => ({ head: state.head })
    }
  },
  $I.named("WorkItem", { description: "Review and publish claims about one numbered step." })
) {}

/**
 * Check each recorded step against the command, its caller and the state on both sides.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import type * as Aggregate from "@alchemy.run/domain/Aggregate"

import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"

import { CurrentActor } from "../Actor/Actor.context.ts"
import { latestClaim, unrefuted } from "./Correction.rules.ts"
import { matchesDependency } from "./Dependency.rules.ts"
import { WorkItemState } from "./WorkItem.state.ts"
import type * as Accept from "./commands/AcceptProposal.command.ts"
import type * as Reject from "./commands/RejectProposal.command.ts"
import type * as Submit from "./commands/SubmitProposal.command.ts"
import type * as Withdraw from "./commands/WithdrawPublication.command.ts"
import type * as Submitted from "./events/ProposalSubmitted.event.ts"
import { Proposer } from "./values/Proposer.value.ts"

type Command = Accept.Command | Reject.Command | Submit.Command | Withdraw.Command
type Event = Aggregate.InstanceOf<
  (typeof Accept.Command | typeof Reject.Command | typeof Submit.Command | typeof Withdraw.Command)["events"][number]
>
type Step = Aggregate.Transition<WorkItemState, Command, Event>
type Rule = (step: Step) => boolean
type Asked = (step: Step) => Effect.Effect<boolean, never, CurrentActor>

/**
 * A delegated run cannot issue a human ruling.
 *
 * @category properties
 */
export const OnlyAPersonRules: Asked = Effect.fn("WorkItem.OnlyAPersonRules")(function* ({
  command,
  events
}): Effect.fn.Return<boolean, never, CurrentActor> {
  if (!("ruler" in command) || A.isReadonlyArrayEmpty(events)) return true
  const actor = yield* CurrentActor
  return O.isNone(actor.agent) && O.isNone(command.ruler.agent)
})

/**
 * Only an administrator of the step's organization can rule in their own name.
 *
 * @category properties
 */
export const OnlyAnAdminRules: Asked = Effect.fn("WorkItem.OnlyAnAdminRules")(function* ({
  command,
  events
}): Effect.fn.Return<boolean, never, CurrentActor> {
  if (!("ruler" in command) || A.isReadonlyArrayEmpty(events)) return true
  const actor = yield* CurrentActor
  return (
    actor.role === "admin"
    && actor.organizationId === command.organizationId
    && actor.memberId === command.ruler.memberId
  )
})

/**
 * Every ruling carries a signature and records the key that signed it.
 *
 * @category properties
 */
export const EveryRulingIsSigned: Rule = ({ command, events }) => {
  if (!("ruler" in command) || A.isReadonlyArrayEmpty(events)) return true
  const signed = command.ruler.signed
  if (O.isNone(signed)) return false
  return A.every(events, (event) => {
    if ("version" in event) return event.version.signedWith === signed.value.keyId
    if ("withdrawal" in event) return event.withdrawal.signedWith === signed.value.keyId
    if ("ruler" in event) return O.exists(event.ruler.signed, (proof) => proof.keyId === signed.value.keyId)
    if ("origin" in event && "ruler" in event.origin)
      return O.exists(event.origin.ruler.signed, (proof) => proof.keyId === signed.value.keyId)
    return true
  })
}

/**
 * A publication uses the head the reviewer saw.
 *
 * @category properties
 */
export const AcceptedAtTheReviewedHead: Rule = ({ before, command, events }) =>
  !A.some(events, (event) => "version" in event) || command.head === before.head

/**
 * A withdrawn step cannot record another event.
 *
 * @category properties
 */
export const AWithdrawalIsFinal: Rule = ({ before, events }) =>
  !WorkItemState.guards.Withdrawn(before) || A.isReadonlyArrayEmpty(events)

/**
 * Once recorded, a publication time cannot disappear or move backwards.
 *
 * @category properties
 */
export const RecordedTimeNeverGoesBack: Rule = ({ before, after }) =>
  O.isNone(before.lastRecordedAt)
  || (O.isSome(after.lastRecordedAt)
    && DateTime.isGreaterThanOrEqualTo(after.lastRecordedAt.value, before.lastRecordedAt.value))

const forAgentSubmissions =
  (check: (claim: Submitted.Event["proposal"], before: WorkItemState) => boolean): Rule =>
  ({ before, events }) =>
    A.every(events, (event) => {
      if (!("proposal" in event)) return true
      const claim = event.proposal
      return !Proposer.guards.Agent(claim.proposer) || check(claim, before)
    })

/**
 * An agent clearing a blocker supplies a holding probe for the current dependency.
 *
 * @category properties
 */
export const AnAgentsClearedCarriesItsProbe: Rule = forAgentSubmissions((claim, before) => {
  if (claim.state !== BlockerState.Enum.Cleared) return true
  if (!A.some(claim.probes, (p) => p.answer === "Holds")) return false
  if (!WorkItemState.guards.Published(before)) return true
  const live = unrefuted(before.versions)
  if (!A.isReadonlyArrayNonEmpty(live)) return true
  const current = latestClaim(live)
  return (
    current.state !== BlockerState.Enum.Blocked
    || A.some(claim.probes, (p) => p.answer === "Holds" && matchesDependency(current.reason)(p.probe))
  )
})

/**
 * An agent refuting a claim supplies a holding probe.
 *
 * @category properties
 */
export const AnAgentsRefutedCarriesAProbe: Rule = forAgentSubmissions(
  (claim) => !O.exists(claim.correction, Correction.guards.Refuted) || A.some(claim.probes, (p) => p.answer === "Holds")
)

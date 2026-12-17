/**
 * What the hourly recheck asks of a step's current version, and the challenge it raises when the answer contradicts
 * that version. The one thing not to break: a challenge only proposes, with the version's own reason and support, and
 * is raised only when `SubmitProposal` would take it as a challenge of the claim still in force.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import type { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import type { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import type { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"

import { currentClaim } from "./Correction.rules.ts"
import { dependencyProbe } from "./Dependency.rules.ts"
import type { Published } from "./WorkItem.state.ts"
import * as Submit from "./commands/SubmitProposal.command.ts"
import { Proposer } from "./values/Proposer.value.ts"

type Recorded = Published["versions"][number]

/**
 * The probes the recheck asks again of a step's current version.
 *
 * **Details**
 *
 * A Cleared version is asked the probes it was accepted with, any of which failing challenges it. A Blocked version
 * is asked the probe of the dependency its reason names ({@link dependencyProbe}), which holding challenges it.
 *
 * @category getters
 */
export const probesToRecheck = (version: Recorded): ReadonlyArray<Probe> =>
  BlockerState.match(version.state, {
    Blocked: () => dependencyProbe(version.reason).pipe(O.toArray),
    Cleared: () => A.map(version.probes, (observed) => observed.probe)
  })

/**
 * The challenge the recheck raises on a step from one fresh probe result, if the result contradicts the claim in force.
 *
 * **Details**
 *
 * The challenge proposes the other state as a change of the current version, from the time the probe was observed,
 * with that version's reason and support and a `Recheck` proposer naming the result and the revision it challenges.
 * A Cleared it proposes carries the holding result as its probe; a Blocked carries none, the failed result sitting in
 * its proposer. `proposalId` names the challenge, and the step's head is the one it was read at.
 *
 * **Gotchas**
 *
 * A result that does not contradict the claim (`NotChecked`, a Blocked whose dependency still fails, a Cleared whose
 * probe still holds) raises nothing. Whether this version, probe and answer were raised before is the model's to say:
 * it refuses a repeat `AlreadyChallenged`.
 *
 * @category constructors
 */
export const challengeOf = ({
  state,
  result,
  proposalId
}: {
  readonly state: Published
  readonly result: ProbeResult
  readonly proposalId: ProposalId
}): O.Option<Submit.Command> =>
  O.flatMap(currentClaim(state.versions), (version) => {
    const who = Proposer.cases.Recheck.make({ result, against: version.revision })
    const proposed = BlockerState.match(version.state, {
      Blocked: (): BlockerState => BlockerState.Enum.Cleared,
      Cleared: (): BlockerState => BlockerState.Enum.Blocked
    })
    const claim = { state: proposed, support: version.support, reason: version.reason }
    return Submit.challengesCurrent({ current: O.some(version), cmd: claim, who })
      ? O.some(
          Submit.Command.make({
            organizationId: state.organizationId,
            item: state.item,
            head: state.head,
            proposalId,
            state: proposed,
            reason: version.reason,
            validFrom: result.at,
            correction: O.some(Correction.cases.Changed.make({})),
            support: version.support,
            probes: BlockerState.is.Cleared(proposed) ? A.of(result) : A.empty<ProbeResult>(),
            proposer: who,
            note: O.none()
          })
        )
      : O.none()
  })

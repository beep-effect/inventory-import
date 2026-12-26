/**
 * What this machine can tell is wrong with an agent's claim before anybody is asked to approve anything, and one real
 * claim to copy the shape of. The one thing not to break: every problem named here is one the site refuses too, so a
 * claim the site would take is never stopped.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { ProposePayload, ProposedSource, ReportedSession } from "@inventory/knowledge-contract/Propose.payload"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import { Note } from "@inventory/knowledge-contract/values/Note.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { Span } from "@inventory/knowledge-contract/values/Span.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { matchesDependency } from "@inventory/knowledge-domain/WorkItem/Dependency.rules"

/** A sentence when the problem is there, none when it is not. */
const when: {
  (sentence: string): (found: boolean) => O.Option<string>
  (found: boolean, sentence: string): O.Option<string>
} = dual(2, (found: boolean, sentence: string): O.Option<string> => (found ? O.some(sentence) : O.none()))

/** Missing probes have their own message. A supplied probe must witness the clearance's reason. */
const mismatchedClearance = (claim: ProposePayload): boolean =>
  claim.state === BlockerState.Enum.Cleared &&
  A.isReadonlyArrayNonEmpty(claim.probes) &&
  !A.some(claim.probes, matchesDependency(claim.reason))

/**
 * Every problem of an agent's claim that needs no site to see, each with what to do; none for a claim ready to send.
 *
 * **Details**
 *
 * It holds the claim against `now` and its own fields: when it starts, whether its head and correction agree, whether
 * a clearance or refutation names a probe, and whether the site can open what it cites.
 *
 * **Gotchas**
 *
 * An empty list does not say the claim is true. The site still opens the evidence, runs the probes and compares the
 * head, and the reviewer rules.
 *
 * @category getters
 */
export const problemsOf = ({
  claim,
  now
}: {
  readonly claim: ProposePayload
  readonly now: DateTime.Utc
}): ReadonlyArray<string> => {
  const refutes = O.filter(claim.correction, Correction.guards.Refuted)
  return A.getSomes([
    claim.validFrom.pipe(
      DateTime.isGreaterThan(now),
      when("validFrom is in the future. Use the time the state really changed.")
    ),
    when(
      claim.head === 0 && O.isSome(claim.correction),
      "head 0 says nothing is published, so there is nothing to correct. Leave correction out, or read the head."
    ),
    when(
      claim.head > 0 && O.isNone(claim.correction),
      'head says a claim is published. Add correction: {"_tag":"Changed"} when the state changed.'
    ),
    when(
      claim.head > 0 && O.exists(refutes, (correction) => correction.refutes === 0 || correction.refutes > claim.head),
      "correction must refute a revision from 1 through head."
    ),
    when(
      (claim.state === BlockerState.Enum.Cleared || O.isSome(refutes)) && A.isReadonlyArrayEmpty(claim.probes),
      "An agent's clearance or refutation needs a probe. When no probe fits the reason, leave it to Benjamin."
    ),
    when(
      mismatchedClearance(claim),
      "No probe matches the reason. Use its matching probe. For a step or a wait on Benjamin, leave it to Benjamin."
    ),
    when(
      A.some(claim.support, (source) => Pointer.guards.SessionSegment(source.pointer)),
      "The site cannot open a SessionSegment. Cite a commit, a pull request, a check run or a plan row."
    )
  ])
}

/** The plan the example cites, at the commit the accepted claim cited. */
const planCommit = "1551fbd251d8e3e3d77a1d3025eb08fc6fe23f86"

/**
 * The first claim the reviewer accepted, as an agent would send it.
 *
 * **Details**
 *
 * The step, the reason, the start and the cited plan row are the accepted claim's. The cited lines, the note and the
 * session label are added: the lines are the sentence of the plan that says the step waits, which the row does not.
 *
 * **Gotchas**
 *
 * It is published already, so the site refuses it if it is sent again.
 *
 * @category constants
 */
export const acceptedClaim = ProposePayload.make({
  item: WorkItemRef.make("goals/knowledge-app#3"),
  proposalId: ProposalId.make("ka3-blocked-1"),
  state: BlockerState.Enum.Blocked,
  reason: Reason.cases.WaitsOnStep.make({ goal: "knowledge-app", step: 2 }),
  validFrom: DateTime.makeUnsafe("2026-12-18T22:53:11.000Z"),
  correction: O.none(),
  support: [
    ProposedSource.make({
      pointer: Pointer.cases.PlanRow.make({
        goal: "knowledge-app",
        step: 3,
        commit: planCommit
      })
    }),
    ProposedSource.make({
      pointer: Pointer.cases.GitRange.make({
        commit: planCommit,
        path: "goals/knowledge-app/PLAN.md",
        // Line 31 of the file: lines count from zero, and the end is left out.
        span: Span.make({ unit: "Line", start: 30, end: 31 })
      })
    })
  ],
  probes: [],
  head: 0,
  note: O.some(Note.make("The plan's Blocker section says steps 3 to 8 wait for step 2.")),
  session: O.some(ReportedSession.make({ harness: "claude-code", session: "your-session-id" })),
  model: O.some("claude-opus-5-5")
})

/**
 * Test 10: the hourly recheck, on the knowledge model over the memory platform. A step is published Blocked, waiting
 * on pull request 704; the pull request merges; one run raises one `Recheck` challenge proposing Cleared with the
 * published version's own support, and the published answer stays as it was. A second run, an hour later, is refused
 * `AlreadyChallenged` and raises nothing.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Identifier } from "@alchemy.run/domain/Aggregate"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { Actor, CurrentActor } from "@inventory/knowledge-domain/Actor/Actor.context"
import { Knowledge, KnowledgeHandlers } from "@inventory/knowledge-domain/Knowledge.model"
import { expectedRulingDigest, validatedProposalDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"
import { EvidenceReaderMemory } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.memory"
import { PlanStepsMemory } from "@inventory/knowledge-domain/WorkItem/PlanSteps.memory"
import { ProbeReaderMemory } from "@inventory/knowledge-domain/WorkItem/ProbeReader.memory"
import type { ProbeReader } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"
import { ProposalRowsMemory } from "@inventory/knowledge-domain/WorkItem/ProposalRows.memory"
import { reviewOf } from "@inventory/knowledge-domain/WorkItem/Ruling.rules"
import { VersionRowsMemory } from "@inventory/knowledge-domain/WorkItem/VersionRows.memory"
import type { VersionRows } from "@inventory/knowledge-domain/WorkItem/VersionRows.port"
import { WorkItem } from "@inventory/knowledge-domain/WorkItem/WorkItem.aggregate"
import { WorkItemState } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"
import * as Accept from "@inventory/knowledge-domain/WorkItem/commands/AcceptProposal.command"
import * as Submit from "@inventory/knowledge-domain/WorkItem/commands/SubmitProposal.command"
import type { Proposal } from "@inventory/knowledge-domain/WorkItem/values/Proposal.value"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"
import { Ruler } from "@inventory/knowledge-domain/WorkItem/values/Ruler.value"
import { Signed } from "@inventory/knowledge-domain/WorkItem/values/Signed.value"
import type { Version } from "@inventory/knowledge-domain/WorkItem/values/Version.value"
import { RecheckRun, RecheckTotals, recheckProbes } from "@inventory/knowledge-host/ProbeRecheck"

const organizationId = OrganizationId.make("org_recheck")
const item = WorkItemRef.make("goals/ui-grammar#12")
const blockedFrom = DateTime.makeUnsafe("2026-12-02T10:00:00.000Z")
const mergedAt = DateTime.makeUnsafe("2026-12-03T09:00:00.000Z")
const platformNow = DateTime.makeUnsafe("2026-12-03T10:00:00.000Z")

/** The step waits on pull request 704; its probe, as GitHub answers it after the merge, holds. */
const merged = ProbeResult.make({
  probe: Probe.cases.PullRequestState.make({ number: 704, is: "Merged" }),
  answer: "Holds",
  at: mergedAt
})

/** The agent that proposes the Blocked claim, and the administrator who accepts it with a passkey. */
const agent = Actor.make({
  organizationId,
  memberId: MemberId.make("member-agent"),
  role: "editor",
  agent: O.some(AgentRun.make({ agent: "Assistant", maxRole: "editor" }))
})
const benjamin = Actor.make({
  organizationId,
  memberId: MemberId.make("member-benjamin"),
  role: "admin",
  agent: O.none()
})

const blocked = Submit.Command.make({
  organizationId,
  item,
  head: 0,
  proposalId: ProposalId.make("p-blocked"),
  state: "Blocked",
  reason: Reason.cases.WaitsOnPullRequest.make({ number: 704 }),
  validFrom: blockedFrom,
  correction: O.none(),
  support: [
    EvidenceRef.make({
      pointer: Pointer.cases.PullRequest.make({ number: 704, head: Str.repeat("c", 40) }),
      digest: O.none(),
      authorship: "Independent"
    })
  ],
  probes: [],
  proposer: Proposer.cases.Agent.make({
    memberId: agent.memberId,
    agent: "Assistant",
    session: O.none(),
    model: O.none()
  }),
  note: O.none()
})

/** Benjamin's accept of the Blocked claim at head zero, its ruling digest signed for the command id it is sent under. */
const acceptId = "accept-p-blocked"
const proposalDigest = validatedProposalDigest(blocked)
const accepted = Accept.Command.make({
  organizationId,
  item,
  head: 0,
  proposalId: blocked.proposalId,
  digest: proposalDigest,
  probes: [],
  openedAt: blockedFrom,
  ruler: Ruler.make({
    memberId: benjamin.memberId,
    role: benjamin.role,
    agent: O.none(),
    signed: O.map(
      expectedRulingDigest({
        organizationId,
        head: 0,
        commandId: acceptId,
        ruling: "Accept",
        proposalId: blocked.proposalId,
        proposalDigest
      }),
      (digest) => Signed.make({ keyId: KeyId.make("benjamin-key"), digest })
    )
  })
})

/** The memory platform, delivering only when drained, on a clock that stands after the merge. */
const memory = InMemory.make({ manual: true, now: () => DateTime.toEpochMillis(platformNow) })

/** The knowledge model with its stores in memory, the probe reader answering the merge, and the stores kept in view. */
const RecheckHost = Knowledge.layer(KnowledgeHandlers).pipe(
  Layer.provideMerge(
    Layer.mergeAll(
      EvidenceReaderMemory([]),
      PlanStepsMemory([]),
      ProbeReaderMemory([merged]),
      ProposalRowsMemory,
      VersionRowsMemory
    )
  ),
  Layer.provide(memory.layer)
)

/** The published versions of a step: none before its first accept. */
const versionsOf = (state: WorkItemState): ReadonlyArray<Version> =>
  WorkItemState.guards.Unpublished(state) ? A.empty() : state.versions

/** The pending proposals of a step that the recheck raised. */
const challengesOf = (state: WorkItemState): ReadonlyArray<Proposal> =>
  A.filter(A.fromIterable(HashMap.values(reviewOf(state).pending)), (proposal) =>
    Proposer.guards.Recheck(proposal.proposer)
  )

/** What a send answered, as a person reads it: committed, or the refusal by name. */
const answered = Result.match({
  onSuccess: () => "Committed",
  onFailure: (refusal: { readonly _tag: string }) => refusal._tag
})

layer(RecheckHost)("the hourly probe recheck", (it) => {
  it.effect(
    "raises one Recheck challenge for a merged pull request with the version's support, changes no answer, and a second run hits AlreadyChallenged",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      never,
      Identifier<typeof WorkItem> | VersionRows | ProbeReader
    > {
      const steps = yield* WorkItem
      const ref = WorkItem.ref(`${organizationId}/${item}`)
      const submitted = yield* steps
        .send(blocked, { commandId: "submit-p-blocked" })
        .pipe(Effect.provideService(CurrentActor, agent), Effect.result)
      const ruled = yield* steps
        .send(accepted, { commandId: acceptId })
        .pipe(Effect.provideService(CurrentActor, benjamin), Effect.result)
      expect([answered(submitted), answered(ruled)]).toEqual(["Committed", "Committed"])
      yield* memory.control.drain
      const before = yield* steps.get(ref)
      expect(A.map(versionsOf(before), (version) => version.state)).toEqual(["Blocked"])

      const first = yield* recheckProbes(
        RecheckRun.make({ organizationId, firedAt: DateTime.makeUnsafe("2026-12-03T10:30:00.000Z") })
      ).pipe(Effect.result)
      expect(first).toEqual(Result.succeed(RecheckTotals.make({ raised: 1, alreadyChallenged: 0, refused: 0 })))
      const afterFirst = yield* steps.get(ref)
      // The answer is unchanged: the same one version at the same head.
      expect(versionsOf(afterFirst)).toEqual(versionsOf(before))
      expect(afterFirst.head).toBe(before.head)
      // One challenge waits: Cleared, against the published revision, with that version's own support.
      const raised = challengesOf(afterFirst)
      expect(A.map(raised, (challenge) => challenge.state)).toEqual(["Cleared"])
      expect(A.map(raised, (challenge) => challenge.support)).toEqual(
        A.map(versionsOf(before), (version) => version.support)
      )
      expect(A.map(raised, (challenge) => challenge.proposer)).toEqual([
        Proposer.cases.Recheck.make({ result: merged, against: before.head })
      ])

      const second = yield* recheckProbes(
        RecheckRun.make({ organizationId, firedAt: DateTime.makeUnsafe("2026-12-03T11:30:00.000Z") })
      ).pipe(Effect.result)
      expect(second).toEqual(Result.succeed(RecheckTotals.make({ raised: 0, alreadyChallenged: 1, refused: 0 })))
      const afterSecond = yield* steps.get(ref)
      expect(challengesOf(afterSecond)).toEqual(raised)
      expect(versionsOf(afterSecond)).toEqual(versionsOf(before))
    })
  )
})

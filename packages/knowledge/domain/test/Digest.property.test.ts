/**
 * Which changes preserve the identity of a supported claim.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { MemberId } from "@inventory/kernel/Ids"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import { Note } from "@inventory/knowledge-contract/values/Note.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { proposalDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"
import { Proposal } from "@inventory/knowledge-domain/WorkItem/values/Proposal.value"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"

it.prop(
  "9. support order and authorship leave a claim unchanged",
  { claim: Proposal, extra: EvidenceRef },
  ({ claim, extra }) => {
    const support = A.prepend(claim.support, extra)
    const digest = proposalDigest(Proposal.make({ ...claim, support }))
    expect(proposalDigest(Proposal.make({ ...claim, support: A.reverse(support) }))).toBe(digest)
    const attributed = (authorship: "Independent" | "SelfSourced") =>
      proposalDigest(
        Proposal.make({ ...claim, support: [EvidenceRef.make(Struct.assign(extra, { authorship })), ...claim.support] })
      )
    expect(attributed("Independent")).toBe(attributed("SelfSourced"))
  }
)

it.prop("10. probe order and observations leave a claim unchanged", { claim: Proposal }, ({ claim }) => {
  const observed = (goal: string) =>
    ProbeResult.make({ probe: Probe.cases.GoalDone.make({ goal }), answer: "Holds", at: claim.validFrom })
  const first = observed("alpha")
  const second = observed("beta")
  const digest = proposalDigest(Proposal.make({ ...claim, probes: [first, second, ...claim.probes] }))
  const changed = ProbeResult.make(Struct.assign(first, { answer: "Fails", at: claim.submittedAt } as const))
  expect(proposalDigest(Proposal.make({ ...claim, probes: [second, first, ...claim.probes] }))).toBe(digest)
  expect(proposalDigest(Proposal.make({ ...claim, probes: [changed, second, ...claim.probes] }))).toBe(digest)
  expect(proposalDigest(Proposal.make({ ...claim, probes: [observed("gamma"), second, ...claim.probes] }))).not.toBe(
    digest
  )
})

it.prop("11. private notes and proposer identity stay out of the digest", { claim: Proposal }, ({ claim }) => {
  const digest = proposalDigest(claim)
  const note = O.some(Note.make("Review this source"))
  expect(proposalDigest(Proposal.make({ ...claim, note }))).toBe(digest)
  const proposer = Proposer.cases.Person.make({ memberId: MemberId.make("another-member") })
  expect(proposalDigest(Proposal.make({ ...claim, proposer }))).toBe(digest)
})

it.prop("12. one millisecond changes the claim", { claim: Proposal }, ({ claim }) => {
  const validFrom = DateTime.add(claim.validFrom, { milliseconds: 1 })
  expect(proposalDigest(Proposal.make({ ...claim, validFrom }))).not.toBe(proposalDigest(claim))
})

it.prop("13. composed and decomposed text have different digests", { claim: Proposal }, ({ claim }) => {
  const digest = (decision: string) =>
    proposalDigest(Proposal.make({ ...claim, reason: Reason.cases.WaitsOnDecision.make({ decision }) }))
  expect(digest("caf\u00e9")).not.toBe(digest("cafe\u0301"))
})

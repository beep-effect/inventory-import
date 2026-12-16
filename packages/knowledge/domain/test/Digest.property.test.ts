/**
 * Which changes preserve the identity of a supported claim.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { MemberId } from "@inventory/kernel/Ids"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import { Note } from "@inventory/knowledge-contract/values/Note.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { proposalDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"
import { Proposal } from "@inventory/knowledge-domain/WorkItem/values/Proposal.value"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"

const digestOf = (input: Parameters<typeof proposalDigest>[0]) => Result.getOrThrow(proposalDigest(input))

it.prop(
  "9. support order and authorship leave a claim unchanged",
  { claim: Proposal, extra: EvidenceRef },
  ({ claim, extra }) => {
    const support = A.prepend(claim.support, extra)
    const digest = digestOf(Proposal.make({ ...claim, support }))
    expect(digestOf(Proposal.make({ ...claim, support: A.reverse(support) }))).toBe(digest)
    const attributed = (authorship: "Independent" | "SelfSourced") =>
      digestOf(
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
  const digest = digestOf(Proposal.make({ ...claim, probes: [first, second, ...claim.probes] }))
  const changed = ProbeResult.make(Struct.assign(first, { answer: "Fails", at: claim.submittedAt } as const))
  expect(digestOf(Proposal.make({ ...claim, probes: [second, first, ...claim.probes] }))).toBe(digest)
  expect(digestOf(Proposal.make({ ...claim, probes: [changed, second, ...claim.probes] }))).toBe(digest)
  expect(digestOf(Proposal.make({ ...claim, probes: [observed("gamma"), second, ...claim.probes] }))).not.toBe(digest)
})

it.prop("11. private notes and proposer identity stay out of the digest", { claim: Proposal }, ({ claim }) => {
  const digest = digestOf(claim)
  const note = O.some(Note.make("Review this source"))
  expect(digestOf(Proposal.make({ ...claim, note }))).toBe(digest)
  const proposer = Proposer.cases.Person.make({ memberId: MemberId.make("another-member") })
  expect(digestOf(Proposal.make({ ...claim, proposer }))).toBe(digest)
})

it.prop("12. one millisecond changes the claim", { claim: Proposal }, ({ claim }) => {
  const milliseconds = DateTime.toEpochMillis(claim.validFrom) > 0 ? -1 : 1
  const validFrom = DateTime.add(claim.validFrom, { milliseconds })
  expect(digestOf(Proposal.make({ ...claim, validFrom }))).not.toBe(digestOf(claim))
})

it.prop("13. composed and decomposed text have different digests", { claim: Proposal }, ({ claim }) => {
  const digest = (decision: string) =>
    digestOf(Proposal.make({ ...claim, reason: Reason.cases.WaitsOnDecision.make({ decision }) }))
  expect(digest("caf\u00e9")).not.toBe(digest("cafe\u0301"))
})

it("rejects lone surrogates before hashing and accepts complete Unicode pairs", () => {
  for (const goal of ["\uD800", "\uDC00", "step-\u{1F600}"]) {
    const valid = Str.isWellFormed(goal)
    expect(S.is(Reason)({ _tag: "WaitsOnGoal", goal })).toBe(valid)
    expect(S.is(Probe)({ _tag: "GoalDone", goal })).toBe(valid)
    expect(S.is(Pointer)({ _tag: "PlanRow", goal, step: 1, commit: Str.repeat("a", 40) })).toBe(valid)
  }
})

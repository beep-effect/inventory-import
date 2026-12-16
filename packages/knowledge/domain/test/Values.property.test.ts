/**
 * A step, a supported claim and the two times needed to read it.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { MemberId } from "@inventory/kernel/Ids"
import { Authorship } from "@inventory/knowledge-contract/values/Authorship.value"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Conclusion } from "@inventory/knowledge-contract/values/Conclusion.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import { GetPulseInput } from "@inventory/knowledge-contract/values/GetPulseInput.value"
import { GetWorkItemInput } from "@inventory/knowledge-contract/values/GetWorkItemInput.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import { ListOpenBlockersInput } from "@inventory/knowledge-contract/values/ListOpenBlockersInput.value"
import { Note } from "@inventory/knowledge-contract/values/Note.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { ProbeAnswer } from "@inventory/knowledge-contract/values/ProbeAnswer.value"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { ProposalStatus } from "@inventory/knowledge-contract/values/ProposalStatus.value"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { Span } from "@inventory/knowledge-contract/values/Span.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { reviewOf, settledIds } from "@inventory/knowledge-domain/WorkItem/Ruling.rules"
import { Unpublished, WorkItemState } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"
import * as ProposalRejected from "@inventory/knowledge-domain/WorkItem/events/ProposalRejected.event"
import { Proposal } from "@inventory/knowledge-domain/WorkItem/values/Proposal.value"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"
import { RejectionOrigin } from "@inventory/knowledge-domain/WorkItem/values/RejectionOrigin.value"
import { Ruler } from "@inventory/knowledge-domain/WorkItem/values/Ruler.value"
import { SessionLabel } from "@inventory/knowledge-domain/WorkItem/values/SessionLabel.value"
import { Signed } from "@inventory/knowledge-domain/WorkItem/values/Signed.value"
import { Version } from "@inventory/knowledge-domain/WorkItem/values/Version.value"
import { Withdrawal } from "@inventory/knowledge-domain/WorkItem/values/Withdrawal.value"

const item = "goals/ui-grammar#12"
const instant = "2026-12-02T12:00:00.000Z"

it.effect(
  "2. identifies a numbered step of a goal",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | WorkItemRef> {
    const decode = S.decodeUnknownEffect(WorkItemRef)
    const decoded = yield* decode(item)
    expect(decoded).toBe(item)
    for (const invalid of ["T-17", "goals/ui-grammar", "goals/ui-grammar#0"]) {
      yield* Effect.flip(decode(invalid))
    }
  })
)

const claim = {
  proposalId: "p1",
  item,
  state: "Blocked",
  reason: Reason.cases.WaitsOnPullRequest.make({ number: 704 }),
  validFrom: instant,
  head: 0,
  probes: [],
  submittedAt: instant,
  digest: Str.repeat("a", 64),
  proposer: Proposer.cases.Person.make({ memberId: MemberId.make("reviewer") }),
  support: [
    {
      pointer: Pointer.cases.PullRequest.make({ number: 704, head: Str.repeat("b", 40) }),
      authorship: "Independent"
    }
  ]
}

it.effect(
  "3. requires support and keeps claims open ended with only two claimable states",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Proposal> {
    const decode = Proposal.decodeUnknownEffect
    expect(Version.fields).not.toHaveProperty("note")
    yield* decode(claim)
    yield* decode({ ...claim, state: "Cleared" })
    for (const change of [{ validUntil: instant }, { support: [] }, { state: "Unknown" }, { state: "Withdrawn" }]) {
      yield* Effect.flip(decode({ ...claim, ...change }))
    }
  })
)

it.effect(
  "4. admits at most 2,000 characters in a review note",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Note> {
    const decode = S.decodeUnknownEffect(Note)
    yield* decode(Str.repeat("a", 2000))
    yield* decode(Str.repeat("😀", 2000))
    yield* Effect.flip(decode(Str.repeat("a", 2001)))
  })
)

it.effect(
  "5. counts Unicode code points and requires a forward span",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Span> {
    const end = Span.lengthOf("A😀B", "CodePoint")
    expect(end).toBe(3)
    expect(Span.lengthOf("Line")("one\ntwo")).toBe(2)
    const decode = S.decodeUnknownEffect(Span)
    yield* decode({ unit: "CodePoint", start: 0, end })
    for (const start of [3, 4]) {
      yield* Effect.flip(decode({ unit: "CodePoint", start, end }))
    }
  })
)

it.effect(
  "6. generates and round-trips the public values and refuses unknown reasons",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Reason> {
    yield* Effect.flip(S.decodeEffect(S.fromJsonString(Reason))('{"_tag":"SomethingElse"}'))
    expect(Unpublished.make({}).head).toBe(0)
    const schemas = [
      WorkItemRef,
      Reason,
      ReturnReason,
      Pointer,
      Proposer,
      Probe,
      ProbeResult,
      Proposal,
      Version,
      WorkItemState,
      WorkItemAnswer,
      Authorship,
      BlockerState,
      Conclusion,
      Correction,
      Digest,
      EvidenceRef,
      GetPulseInput,
      GetWorkItemInput,
      KeyId,
      ListOpenBlockersInput,
      Note,
      ProbeAnswer,
      ProposalId,
      ProposalStatus,
      Revision,
      Ruler,
      SessionLabel,
      Signed,
      Span,
      Withdrawal
    ]
    for (const schema of schemas) {
      const checks = new TestSchema.Asserts(schema)
      checks.arbitrary().verifyGeneration()
      yield* checks.verifyRoundTripEffect()
    }
  })
)

it.effect(
  "7. requires both valid time and knowledge time on each historical read",
  Effect.fnUntraced(function* (): Effect.fn.Return<
    void,
    S.SchemaError | GetWorkItemInput | ListOpenBlockersInput | GetPulseInput
  > {
    for (const schema of [GetWorkItemInput, ListOpenBlockersInput, GetPulseInput]) {
      const fields = schema === GetWorkItemInput ? { item } : {}
      const decode = S.decodeUnknownEffect(schema)
      yield* decode({ ...fields, validAt: instant, knownAt: instant })
      yield* Effect.flip(decode({ ...fields, validAt: instant }))
      yield* Effect.flip(decode({ ...fields, knownAt: instant }))
    }
  })
)

it.effect(
  "a duplicate return recorded before batching still settles exactly its own proposal",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const origin = yield* S.decodeEffect(S.fromJsonString(RejectionOrigin))(
      '{"_tag":"AlreadyPublished","acceptedProposalId":"accepted"}'
    )
    const event = ProposalRejected.Event.make({ proposalId: ProposalId.make("duplicate"), origin })
    expect(settledIds(event)).toEqual(["duplicate"])
  })
)

it.effect(
  "unpublished steps read both absent collections and previously stored pending and ruled IDs",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const decode = S.decodeUnknownEffect(Unpublished)
    const initial = yield* decode({ status: "Unpublished", head: 0, challenges: [] })
    expect(O.isNone(initial.pending)).toBe(true)
    expect(O.isNone(initial.ruled)).toBe(true)
    const empty = reviewOf(initial)
    expect(HashMap.isEmpty(empty.pending)).toBe(true)
    expect(HashSet.isEmpty(empty.ruled)).toBe(true)
    const previous = yield* decode({
      status: "Unpublished",
      head: 0,
      challenges: [],
      pending: HashMap.make(["p1", claim]),
      ruled: HashSet.make("settled")
    })
    const stored = reviewOf(previous)
    expect(HashMap.has(stored.pending, ProposalId.make("p1"))).toBe(true)
    expect(HashSet.has(stored.ruled, ProposalId.make("settled"))).toBe(true)
  })
)

/**
 * A step, a supported claim and the two times needed to read it.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

const item = "goals/ui-grammar#12"
const instant = "2026-12-02T12:00:00.000Z"

it("2. identifies a numbered step of a goal", async () => {
  const { WorkItemRef } = await import("@inventory/knowledge-contract/values/WorkItemRef.value")
  const decode = S.decodeUnknownResult(WorkItemRef)
  expect(decode(item)).toEqual(Result.succeed(item))
  for (const invalid of ["T-17", "goals/ui-grammar", "goals/ui-grammar#0"]) {
    expect(Result.isFailure(decode(invalid))).toBe(true)
  }
})

it("3. requires support and keeps claims open ended with only two claimable states", async () => {
  const { Proposal } = await import("../src/WorkItem/values/Proposal.value.ts")
  const { Reason } = await import("@inventory/knowledge-contract/values/Reason.value")
  const { Pointer } = await import("@inventory/knowledge-contract/values/Pointer.value")
  const { Proposer } = await import("../src/WorkItem/values/Proposer.value.ts")
  const { MemberId } = await import("@inventory/kernel/Ids")
  const decode = S.decodeUnknownResult(Proposal)
  const claim = {
    proposalId: "p1",
    item,
    state: "Blocked",
    reason: Reason.cases.WaitsOnPullRequest.make({ number: 704 }),
    validFrom: instant,
    head: 0,
    probes: [],
    submittedAt: instant,
    digest: "a".repeat(64),
    proposer: Proposer.cases.Person.make({ memberId: MemberId.make("reviewer") }),
    support: [
      { pointer: Pointer.cases.PullRequest.make({ number: 704, head: "b".repeat(40) }), authorship: "Independent" }
    ]
  }
  expect(Result.isSuccess(decode(claim))).toBe(true)
  expect(Result.isSuccess(decode({ ...claim, state: "Cleared" }))).toBe(true)
  for (const change of [{ validUntil: instant }, { support: [] }, { state: "Unknown" }, { state: "Withdrawn" }]) {
    expect(Result.isFailure(decode({ ...claim, ...change }))).toBe(true)
  }
})

it("4. admits at most 2,000 characters in a review note", async () => {
  const { Note } = await import("@inventory/knowledge-contract/values/Note.value")
  const decode = S.decodeUnknownResult(Note)
  expect(Result.isSuccess(decode("a".repeat(2000)))).toBe(true)
  expect(Result.isFailure(decode("a".repeat(2001)))).toBe(true)
})

it("5. counts Unicode code points and requires a forward span", async () => {
  const { Span } = await import("@inventory/knowledge-contract/values/Span.value")
  const end = Span.lengthOf("A😀B", "CodePoint")
  expect(end).toBe(3)
  const decode = S.decodeUnknownResult(Span)
  expect(Result.isSuccess(decode({ unit: "CodePoint", start: 0, end }))).toBe(true)
  for (const start of [3, 4]) {
    expect(Result.isFailure(decode({ unit: "CodePoint", start, end }))).toBe(true)
  }
})

it("6. generates and round-trips the public values and refuses unknown reasons", async () => {
  const { Reason } = await import("@inventory/knowledge-contract/values/Reason.value")
  expect(Result.isFailure(S.decodeUnknownResult(S.fromJsonString(Reason))('{"_tag":"SomethingElse"}'))).toBe(true)
  const schemas = [
    (await import("@inventory/knowledge-contract/values/WorkItemRef.value")).WorkItemRef,
    Reason,
    (await import("@inventory/knowledge-contract/values/ReturnReason.value")).ReturnReason,
    (await import("@inventory/knowledge-contract/values/Pointer.value")).Pointer,
    (await import("../src/WorkItem/values/Proposer.value.ts")).Proposer,
    (await import("@inventory/knowledge-contract/values/Probe.value")).Probe,
    (await import("@inventory/knowledge-contract/values/ProbeResult.value")).ProbeResult,
    (await import("../src/WorkItem/values/Proposal.value.ts")).Proposal,
    (await import("../src/WorkItem/values/Version.value.ts")).Version,
    (await import("../src/WorkItem/WorkItem.state.ts")).WorkItemState,
    (await import("@inventory/knowledge-contract/values/WorkItemAnswer.value")).WorkItemAnswer
  ]
  for (const schema of schemas) {
    const checks = new TestSchema.Asserts(schema)
    checks.arbitrary().verifyGeneration()
    await Effect.runPromise(checks.verifyRoundTripEffect())
  }
})

it("7. requires both valid time and knowledge time on each historical read", async () => {
  const { GetWorkItemInput } = await import("@inventory/knowledge-contract/values/GetWorkItemInput.value")
  const { ListOpenBlockersInput } = await import("@inventory/knowledge-contract/values/ListOpenBlockersInput.value")
  const { GetPulseInput } = await import("@inventory/knowledge-contract/values/GetPulseInput.value")
  for (const schema of [GetWorkItemInput, ListOpenBlockersInput, GetPulseInput]) {
    const fields = schema === GetWorkItemInput ? { item } : {}
    const decode = S.decodeUnknownResult(schema)
    expect(Result.isSuccess(decode({ ...fields, validAt: instant, knownAt: instant }))).toBe(true)
    expect(Result.isFailure(decode({ ...fields, validAt: instant }))).toBe(true)
    expect(Result.isFailure(decode({ ...fields, knownAt: instant }))).toBe(true)
  }
})

/**
 * A step, a supported claim and the two times needed to read it.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { MemberId } from "@inventory/kernel/Ids"
import { GetPulseInput } from "@inventory/knowledge-contract/values/GetPulseInput.value"
import { GetWorkItemInput } from "@inventory/knowledge-contract/values/GetWorkItemInput.value"
import { ListOpenBlockersInput } from "@inventory/knowledge-contract/values/ListOpenBlockersInput.value"
import { Note } from "@inventory/knowledge-contract/values/Note.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import { Span } from "@inventory/knowledge-contract/values/Span.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

import { WorkItemState } from "../src/WorkItem/WorkItem.state.ts"
import { Proposal } from "../src/WorkItem/values/Proposal.value.ts"
import { Proposer } from "../src/WorkItem/values/Proposer.value.ts"
import { Version } from "../src/WorkItem/values/Version.value.ts"

const item = "goals/ui-grammar#12"
const instant = "2026-12-02T12:00:00.000Z"

it.effect("2. identifies a numbered step of a goal", () =>
  Effect.gen(function* () {
    const decode = S.decodeUnknownEffect(WorkItemRef)
    expect(yield* decode(item)).toBe(item)
    for (const invalid of ["T-17", "goals/ui-grammar", "goals/ui-grammar#0"]) {
      yield* Effect.flip(decode(invalid))
    }
  })
)

it.effect("3. requires support and keeps claims open ended with only two claimable states", () =>
  Effect.gen(function* () {
    const decode = S.decodeUnknownEffect(Proposal)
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
    yield* decode(claim)
    yield* decode({ ...claim, state: "Cleared" })
    for (const change of [{ validUntil: instant }, { support: [] }, { state: "Unknown" }, { state: "Withdrawn" }]) {
      yield* Effect.flip(decode({ ...claim, ...change }))
    }
  })
)

it.effect("4. admits at most 2,000 characters in a review note", () =>
  Effect.gen(function* () {
    const decode = S.decodeUnknownEffect(Note)
    yield* decode(Str.repeat("a", 2000))
    yield* Effect.flip(decode(Str.repeat("a", 2001)))
  })
)

it.effect("5. counts Unicode code points and requires a forward span", () =>
  Effect.gen(function* () {
    const end = Span.lengthOf("A😀B", "CodePoint")
    expect(end).toBe(3)
    const decode = S.decodeUnknownEffect(Span)
    yield* decode({ unit: "CodePoint", start: 0, end })
    for (const start of [3, 4]) {
      yield* Effect.flip(decode({ unit: "CodePoint", start, end }))
    }
  })
)

it.effect("6. generates and round-trips the public values and refuses unknown reasons", () =>
  Effect.gen(function* () {
    yield* Effect.flip(S.decodeUnknownEffect(S.fromJsonString(Reason))('{"_tag":"SomethingElse"}'))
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
      WorkItemAnswer
    ]
    for (const schema of schemas) {
      const checks = new TestSchema.Asserts(schema)
      checks.arbitrary().verifyGeneration()
      yield* checks.verifyRoundTripEffect()
    }
  })
)

it.effect("7. requires both valid time and knowledge time on each historical read", () =>
  Effect.gen(function* () {
    for (const schema of [GetWorkItemInput, ListOpenBlockersInput, GetPulseInput]) {
      const fields = schema === GetWorkItemInput ? { item } : {}
      const decode = S.decodeUnknownEffect(schema)
      yield* decode({ ...fields, validAt: instant, knownAt: instant })
      yield* Effect.flip(decode({ ...fields, validAt: instant }))
      yield* Effect.flip(decode({ ...fields, knownAt: instant }))
    }
  })
)

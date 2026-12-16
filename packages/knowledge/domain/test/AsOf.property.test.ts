/**
 * The two clocks of T-17 and what a correction can change.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import type { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { answerAt } from "@inventory/knowledge-domain/WorkItem/AsOf.rules"
import { Published, Unpublished, Withdrawn } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"
import { Version } from "@inventory/knowledge-domain/WorkItem/values/Version.value"
import { Withdrawal } from "@inventory/knowledge-domain/WorkItem/values/Withdrawal.value"

const dec: {
  (time: string): (day: number) => DateTime.Utc
  (day: number, time: string): DateTime.Utc
} = dual(2, (day: number, time: string): DateTime.Utc => DateTime.makeUnsafe(`2026-12-0${day}T${time}:00Z`))
const noon = dec("12:00")
const step = { organizationId: OrganizationId.make("org_a"), item: WorkItemRef.make("goals/t-17#1") }
const reviewer = { ruledBy: MemberId.make("admin"), signedWith: KeyId.make("key") }
const changed = O.some(Correction.cases.Changed.make({}))
const refuted = (revision: number) => O.some(Correction.cases.Refuted.make({ refutes: Revision.make(revision) }))
const version: {
  (
    state: BlockerState,
    validFrom: DateTime.Utc,
    recordedAt: DateTime.Utc,
    correction: O.Option<Correction>
  ): (revision: number) => Version
  (
    revision: number,
    state: BlockerState,
    validFrom: DateTime.Utc,
    recordedAt: DateTime.Utc,
    correction: O.Option<Correction>
  ): Version
} = dual(
  5,
  (
    revision: number,
    state: BlockerState,
    validFrom: DateTime.Utc,
    recordedAt: DateTime.Utc,
    correction: O.Option<Correction>
  ): Version =>
    Version.make({
      ...reviewer,
      revision: Revision.make(revision),
      proposalId: ProposalId.make(`p${revision}`),
      state,
      validFrom,
      recordedAt,
      correction,
      reason: Reason.cases.WaitsOnPullRequest.make({ number: 704 }),
      support: [
        EvidenceRef.make({
          pointer: Pointer.cases.PullRequest.make({ number: 704, head: Str.repeat("b", 40) }),
          digest: O.none(),
          authorship: "Independent"
        })
      ],
      probes: [],
      proposer: Proposer.cases.Person.make({ memberId: MemberId.make("editor") })
    })
)

const published = (...versions: A.NonEmptyArray<Version>) => {
  const last = A.lastNonEmpty(versions)
  return Published.make({ ...step, versions, head: last.revision, lastRecordedAt: O.some(last.recordedAt) })
}
const first = version(1, "Blocked", dec(1, "09:00"), noon(1), O.none())
const second = version(2, "Cleared", dec(2, "10:00"), dec(3, "09:00"), changed)
const history = published(first, second)
const later = dec(3, "10:00")

const expectVersion: {
  (expected: Version): (answer: WorkItemAnswer) => void
  (answer: WorkItemAnswer, expected: Version): void
} = dual(2, (answer: WorkItemAnswer, expected: Version): void => {
  expect(WorkItemAnswer.guards.Answered(answer)).toBe(true)
  expect(answer).toMatchObject({
    state: expected.state,
    reason: expected.reason,
    validFrom: expected.validFrom,
    recordedAt: expected.recordedAt,
    correction: expected.correction,
    pointers: A.map(expected.support, (source) => source.pointer)
  })
})

it("15. T-17 was blocked at noon as known that evening", () => {
  expectVersion(answerAt(history, noon(2), dec(2, "18:00")), first)
})

it("16. the next morning reveals the clearance at the same noon", () => {
  expectVersion(answerAt(noon(2), later)(history), second)
})

it("17. a change applies from its exact start and recording instant", () => {
  expectVersion(answerAt(history, dec(2, "09:59"), later), first)
  expectVersion(answerAt(history, dec(2, "10:00"), later), second)
  expectVersion(answerAt(history, noon(2), second.recordedAt), second)
})

it("18. withdrawal overrides every historical cutoff", () => {
  const at = dec(4, "09:00")
  const head = Revision.make(3)
  const state = Withdrawn.make({
    ...step,
    versions: history.versions,
    head,
    lastRecordedAt: O.some(at),
    withdrawal: Withdrawal.make({ ...reviewer, revision: head, at, openedAt: dec(4, "08:00") })
  })
  for (const cutoff of [dec(1, "08:00"), noon(2), noon(5)]) {
    expect(WorkItemAnswer.guards.Withdrawn(answerAt(state, noon(2), cutoff))).toBe(true)
  }
})

it("19. a refuted start leaves a gap before the corrected start", () => {
  const corrected = version(2, "Blocked", noon(3), noon(4), refuted(1))
  const state = published(first, corrected)
  expectVersion(answerAt(state, noon(2), noon(2)), first)
  expect(WorkItemAnswer.guards.NotKnown(answerAt(state, noon(2), noon(5)))).toBe(true)
  expectVersion(answerAt(state, noon(3), noon(5)), corrected)
})

it("20. a correction preserves later changes and never revives a refuted claim", () => {
  const clearance = version(2, "Cleared", noon(3), noon(3), changed)
  const repair = version(3, "Blocked", noon(2), noon(4), refuted(1))
  const state = published(first, clearance, repair)
  expectVersion(answerAt(state, noon(2), noon(5)), repair)
  expectVersion(answerAt(state, noon(4), noon(5)), clearance)
  const chain = published(
    first,
    version(2, "Blocked", noon(2), noon(3), refuted(1)),
    version(3, "Blocked", noon(3), noon(4), refuted(2))
  )
  expect(WorkItemAnswer.guards.NotKnown(answerAt(chain, noon(2), noon(5)))).toBe(true)
})

it("breaks equal valid starts by highest surviving revision", () => {
  const replacement = version(3, "Blocked", second.validFrom, noon(4), refuted(1))
  const state = published(first, second, replacement)
  expectVersion(answerAt(state, noon(2), later), second)
  expectVersion(answerAt(state, noon(2), noon(4)), replacement)
})

it("21. two changes retain all three intervals", () => {
  const clearance = version(2, "Cleared", noon(2), noon(2), changed)
  const reopened = version(3, "Blocked", noon(3), noon(3), changed)
  const state = published(first, clearance, reopened)
  expectVersion(answerAt(state, noon(1), noon(5)), first)
  expectVersion(answerAt(state, noon(2), noon(5)), clearance)
  expectVersion(answerAt(state, noon(3), noon(5)), reopened)
})

it.prop(
  "22. only an intervening refutation can move the answer backward",
  {
    revisions: S.NonEmptyArray(S.Boolean),
    validAt: S.Literals([1, 2, 3, 4, 5])
  },
  ({ revisions, validAt }) => {
    const versions = A.map(revisions, (refutes, i) => {
      const at = DateTime.add(first.recordedAt, { days: i + 1 })
      return version(i + 2, i % 2 === 0 ? "Cleared" : "Blocked", at, at, refutes ? refuted(i + 1) : changed)
    })
    const state = published(first, ...versions)
    const read = (v: Version) => answerAt(state, noon(validAt), v.recordedAt)
    let previous = read(first)
    for (const current of versions) {
      const next = read(current)
      if (O.exists(current.correction, Correction.guards.Changed) && WorkItemAnswer.guards.Answered(previous)) {
        expect(
          WorkItemAnswer.guards.Answered(next) && DateTime.isGreaterThanOrEqualTo(next.validFrom, previous.validFrom)
        ).toBe(true)
      }
      previous = next
    }
  }
)

it.prop(
  "23. an unpublished step is unknown at any pair of instants",
  {
    validAt: S.DateTimeUtcFromString,
    knownAt: S.DateTimeUtcFromString
  },
  ({ validAt, knownAt }) => {
    expect(WorkItemAnswer.guards.NotKnown(answerAt(Unpublished.make({}), validAt, knownAt))).toBe(true)
  }
)

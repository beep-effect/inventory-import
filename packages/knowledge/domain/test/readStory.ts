/**
 * Each read uses the in-process client over a fresh command host and its projections.
 *
 * @packageDocumentation
 */

import { expect } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import type { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Span } from "@inventory/knowledge-contract/values/Span.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import type { Actor } from "@inventory/knowledge-domain/Actor/Actor.context"
import { CurrentActor } from "@inventory/knowledge-domain/Actor/Actor.context"
import { Session } from "@inventory/knowledge-domain/Actor/Session.middleware"
import { KnowledgeMember } from "@inventory/knowledge-domain/KnowledgeMember.api"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"

import {
  accept,
  approve,
  clear,
  currentDigest,
  evidence,
  identity,
  item,
  openHost,
  organizationId,
  reject,
  submit,
  withdraw
} from "./commandStory.ts"

type Client = Context.Service.Shape<typeof KnowledgeMember.Client>
type Host = Effect.Success<typeof openHost>
type Request = Parameters<Host["send"]>[0]
const step = (n: number) => WorkItemRef.make(`goals/t-17#${n}`)
const at = DateTime.makeUnsafe
const cutoff = { validAt: at(25), knownAt: at(40) }
const period = { from: at(0), until: at(60 * 60000) }
const key = `${organizationId}/${item}`

const story = Effect.gen(function* () {
  const { model, send, drain, receipts } = yield* openHost
  const client = Effect.fnUntraced(function* (actor: Actor): Effect.fn.Return<Client, never, Scope.Scope> {
    const session = Context.add(model, Session, (effect) => Effect.provideService(effect, CurrentActor, actor))
    const context = yield* Layer.build(
      KnowledgeMember.layerClientInProcess.pipe(Layer.provide(Layer.succeedContext(session)))
    )
    return Context.get(context, KnowledgeMember.Client)
  })
  const admin = yield* client(identity("Benjamin"))
  const agent = yield* client(identity("EditorAgent"))
  const commit = Effect.fnUntraced(function* (request: Request): Effect.fn.Return<void> {
    const result = yield* send(request)
    expect(result.result).toBe("Committed")
    yield* drain
  })
  return { admin, agent, client, commit, receipts }
})

const plan = EvidenceRef.make({
  pointer: Pointer.cases.PlanRow.make({ goal: "t-17", step: 1, commit: Str.repeat("a", 40) }),
  digest: O.none(),
  authorship: "SelfSourced"
})
const report = (id: string): Request => ({ ...submit, id, proposalId: id })
const clearance = { ...submit, state: "Cleared", probe: "Holds" } as const
const challenge = { ...report("challenge"), head: 1, start: 14, correction: "Changed", recheck: 1 } as const

export const queueStory = Effect.gen(function* () {
  const { admin, commit } = yield* story
  for (const now of [10, 11, 12]) yield* commit({ ...report(`session-${now}`), now, evidence: plan })
  yield* commit(clearance)
  const before = yield* admin.ListReviewQueue({}).pipe(Effect.orDie)
  yield* commit({ ...accept, probe: "Holds" })
  yield* commit({ ...challenge, now: 20 })
  const afterReview = yield* admin.ListReviewQueue({}).pipe(Effect.orDie)
  yield* commit({ ...withdraw, now: 21 })
  const afterWithdrawal = yield* admin.ListReviewQueue({}).pipe(Effect.orDie)
  return { before: before.entries, afterReview: afterReview.entries, afterWithdrawal: afterWithdrawal.entries }
})

export const privacyStory = Effect.fnUntraced(function* (note: string): Effect.fn.Return<
  {
    readonly queue: unknown
    readonly item: unknown
    readonly mine: unknown
    readonly versions: unknown
    readonly blockers: unknown
    readonly pulse: unknown
    readonly measures: unknown
  },
  never,
  Scope.Scope
> {
  const { admin, agent, commit } = yield* story
  yield* commit(submit)
  yield* commit(accept)
  yield* commit({ ...clear, now: 20, note, probe: "Holds" })
  const queue = yield* admin.ListReviewQueue({}).pipe(Effect.orDie)
  const answer = yield* agent.GetWorkItem({ item, ...cutoff }).pipe(Effect.orDie)
  const mine = yield* agent.ListMyProposals({}).pipe(Effect.orDie)
  const versions = yield* admin.GetWorkItemVersions.get(key).pipe(Effect.orDie)
  const blockers = yield* admin.ListOpenBlockers(cutoff).pipe(Effect.orDie)
  const pulse = yield* admin.GetPulse(cutoff).pipe(Effect.orDie)
  const measures = yield* admin.GetReviewMeasures(period).pipe(Effect.orDie)
  return { queue, item: answer, mine, versions, blockers, pulse, measures }
})

export const ownStory = Effect.gen(function* () {
  const { agent, commit } = yield* story
  yield* commit(report("agent-a"))
  yield* commit({ ...report("agent-b"), agentName: "Another" })
  yield* commit({ ...accept, proposalId: "agent-b" })
  yield* commit({ ...withdraw, now: 20 })
  const page = yield* agent.ListMyProposals({}).pipe(Effect.orDie)
  return A.map(page.entries, (row) => Struct.assign(row, { returnReason: O.getOrThrow(row.returnReason) }))
})

export const evidenceStory = Effect.gen(function* () {
  const { admin, agent, commit } = yield* story
  const changed = Digest.make(Str.repeat("c", 64))
  const open = ({ id, pointer, reader }: { readonly id: string; readonly pointer: Pointer; readonly reader: Client }) =>
    reader
      .OpenEvidence({ item, proposalId: ProposalId.make(id), pointer })
      .pipe(Effect.match({ onSuccess: (r) => r.sentence, onFailure: (e) => e._tag }))
  for (const [id, digest] of [
    ["intact", currentDigest],
    ["edited", changed]
  ] as const) {
    yield* commit({
      ...report(id),
      evidence: EvidenceRef.make({ pointer: evidence.pointer, digest: O.some(digest), authorship: "Independent" })
    })
  }
  yield* commit({ ...report("missing"), evidence: plan })
  yield* commit(report("unverified"))
  const unverified = yield* open({ reader: admin, id: "unverified", pointer: evidence.pointer })
  const matching = yield* open({ reader: admin, id: "intact", pointer: evidence.pointer })
  const edited = yield* open({ reader: admin, id: "edited", pointer: evidence.pointer })
  const unreadable = yield* open({ reader: admin, id: "missing", pointer: plan.pointer })
  const denied = yield* open({ reader: agent, id: "intact", pointer: evidence.pointer })
  return { matching, unverified, changed: edited, unreadable, agent: denied }
})

export const versionStory = Effect.gen(function* () {
  const { admin, commit, receipts } = yield* story
  yield* commit(submit)
  yield* commit(accept)
  yield* commit({ ...clear, actor: "Benjamin", correction: 1, now: 21 })
  yield* commit({ ...approve, now: 23 })
  const atLeast = receipts()
  yield* commit({ ...withdraw, head: 2, now: 24 })
  const read = yield* admin.GetWorkItemVersions.get(key, { atLeast }).pipe(Effect.orDie)
  const present = O.fromNullOr(read)
  const history = O.getOrThrow(present)
  const closed = O.getOrThrow(history.withdrawal)
  const versions = A.map(history.versions, ({ version, refuted, correction, acceptance }) => ({
    validFrom: DateTime.toEpochMillis(version.validFrom),
    recordedAt: DateTime.toEpochMillis(version.recordedAt),
    refuted,
    correction,
    acceptance,
    proposer: Proposer.guards.Recheck(version.proposer) ? "system" : version.proposer.memberId,
    ruler: version.ruledBy
  }))
  const answers = yield* Effect.forEach(
    [11, 22, 25],
    (time) =>
      admin.GetWorkItem({ item, validAt: at(time), knownAt: at(time) }).pipe(
        Effect.map((x) => x.sentence),
        Effect.orDie
      ),
    { concurrency: 1 }
  )
  return { versions, withdrawal: { at: DateTime.toEpochMillis(closed.at), ruledBy: closed.ruledBy }, answers }
})

const populate = Effect.fnUntraced(function* (commit: Effect.Success<typeof story>["commit"]): Effect.fn.Return<void> {
  yield* commit(submit)
  yield* commit(accept)
  yield* commit({ ...challenge, now: 20, state: "Cleared", probe: "Holds" })
  yield* commit({ ...clearance, item: step(2), id: "second", now: 21 })
  yield* commit({ ...accept, item: step(2), id: "publish-two", probe: "Holds", now: 22 })
  yield* commit({ ...submit, item: step(3), id: "third", start: 30, now: 31 })
  yield* commit({ ...accept, item: step(3), id: "publish-three", now: 32 })
})
export const blockerStory = Effect.gen(function* () {
  const { admin, commit } = yield* story
  yield* populate(commit)
  const page = yield* admin.ListOpenBlockers(cutoff).pipe(Effect.orDie)
  const answers = yield* Effect.forEach(
    [item, step(2), step(3)],
    (ref) =>
      admin.GetWorkItem({ item: ref, ...cutoff }).pipe(
        Effect.map((answer) => ({ ref, answer })),
        Effect.orDie
      ),
    { concurrency: 1 }
  )
  const folded = A.flatMap(answers, ({ ref, answer }) =>
    WorkItemAnswer.guards.Answered(answer) && BlockerState.is.Blocked(answer.state)
      ? [
          {
            item: ref,
            reason: answer.reason,
            validFrom: DateTime.toEpochMillis(answer.validFrom),
            challenged: ref === item
          }
        ]
      : []
  )
  return {
    listed: A.map(page.entries, (row) => ({ ...row, validFrom: DateTime.toEpochMillis(row.validFrom) })),
    folded
  }
})

export const pulseStory = Effect.gen(function* () {
  const { admin, commit } = yield* story
  yield* populate(commit)
  for (const id of [1, 2, 3, 4, 5])
    yield* commit({ ...report(`pending-${id}`), head: 1, correction: "Changed", start: 16, now: 33 })
  yield* commit({ ...submit, item: step(5), id: "fifth", now: 34 })
  yield* commit({ ...accept, item: step(5), id: "publish-five", now: 35 })
  yield* commit({ ...withdraw, item: step(5), id: "close-five", now: 36 })
  return yield* admin.GetPulse(cutoff).pipe(Effect.orDie)
})

export const measureStory = Effect.gen(function* () {
  const { admin, commit } = yield* story
  const minute = 60000
  const second = { harness: "Claude", model: "B" } as const
  yield* commit({ ...submit, now: minute })
  yield* commit({ ...accept, now: 5 * minute, openedAt: 3 * minute })
  yield* commit({ ...report("returned"), ...second, item: step(2), now: 6 * minute })
  yield* commit({ ...reject, item: step(2), proposalId: "returned", now: 11 * minute, openedAt: 7 * minute })
  yield* commit({ ...withdraw, now: 18 * minute, openedAt: 12 * minute })
  yield* commit({ ...report("waiting-1"), item: step(2), now: 30 * minute })
  yield* commit({ ...report("waiting-2"), ...second, item: step(2), now: 40 * minute })
  yield* commit({ ...report("waiting-3"), ...second, item: step(2), now: 50 * minute })
  return yield* admin.GetReviewMeasures(period).pipe(Effect.orDie)
})

export const spanStory = Effect.gen(function* () {
  const { admin, commit } = yield* story
  for (const start of [1, 3]) {
    const pointer = Pointer.cases.GitRange.make({
      commit: Str.repeat("a", 40),
      path: "src/index.ts",
      span: Span.make({ unit: "Line", start, end: start + 1 })
    })
    yield* commit({
      ...report(`range-${start}`),
      evidence: EvidenceRef.make({ pointer, digest: O.some(currentDigest), authorship: "Independent" })
    })
  }
  const queue = yield* admin.ListReviewQueue({}).pipe(Effect.orDie)
  return queue.entries
})

export const closureStory = Effect.gen(function* () {
  const { admin, commit } = yield* story
  const minute = 60000
  yield* commit({ ...submit, now: minute })
  yield* commit({ ...report("duplicate"), now: 2 * minute })
  yield* commit({ ...report("second-duplicate"), now: 3 * minute })
  yield* commit({ ...accept, now: 5 * minute, openedAt: 3 * minute })
  yield* commit({ ...report("explicit"), item: step(2), now: 6 * minute })
  yield* commit({
    ...reject,
    item: step(2),
    proposalId: "explicit",
    returnReason: "AlreadyPublished",
    now: 11 * minute,
    openedAt: 7 * minute
  })
  return yield* admin.GetReviewMeasures(period).pipe(Effect.orDie)
})

/** What `reader` reads of `proposalId` for signing: the answer, or the name of its refusal. */
const toSign = (read: { readonly reader: Client; readonly proposalId: string }) =>
  read.reader
    .GetPendingProposal({ proposalId: ProposalId.make(read.proposalId) })
    .pipe(Effect.match({ onSuccess: (answer): PendingProposalAnswer | string => answer, onFailure: (e) => e._tag }))

export const signingStory = Effect.gen(function* () {
  const { admin, agent, client, commit } = yield* story
  const elsewhere = yield* client(identity("OtherOrganization"))
  const editor = yield* client(identity("Editor"))
  yield* commit(submit)
  yield* commit({ ...report("self"), evidence: plan })
  yield* commit({ ...clearance, id: "clearance", proposalId: "cleared" })
  const pending = yield* toSign({ reader: admin, proposalId: "p1" })
  const selfSourced = yield* toSign({ reader: admin, proposalId: "self" })
  const cleared = yield* toSign({ reader: admin, proposalId: "cleared" })
  const otherOrganization = yield* toSign({ reader: elsewhere, proposalId: "p1" })
  const unknown = yield* toSign({ reader: admin, proposalId: "nobody" })
  const byEditor = yield* toSign({ reader: editor, proposalId: "p1" })
  const byAgent = yield* toSign({ reader: agent, proposalId: "p1" })
  yield* commit(reject)
  const ruled = yield* toSign({ reader: admin, proposalId: "p1" })
  return { pending, selfSourced, cleared, otherOrganization, unknown, byEditor, byAgent, ruled }
})

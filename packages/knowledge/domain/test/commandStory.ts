/**
 * Inputs to one isolated T-17 story. A ruling signs the digest of the named submission unless the story changes it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import * as InMemory from "@alchemy.run/domain/InMemory"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Correction } from "@inventory/knowledge-contract/values/Correction.value"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import type { ProbeAnswer } from "@inventory/knowledge-contract/values/ProbeAnswer.value"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import type { ReturnReason } from "@inventory/knowledge-contract/values/ReturnReason.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { Actor, CurrentActor } from "@inventory/knowledge-domain/Actor/Actor.context"
import { knowledgeMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { Knowledge } from "@inventory/knowledge-domain/Knowledge.model"
import { rulingDigest, validatedProposalDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"
import { reviewOf } from "@inventory/knowledge-domain/WorkItem/Ruling.rules"
import { isSelfAccepted } from "@inventory/knowledge-domain/WorkItem/Separation.rules"
import { WorkItem } from "@inventory/knowledge-domain/WorkItem/WorkItem.aggregate"
import { Published, Unpublished, WorkItemState } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"
import * as Accept from "@inventory/knowledge-domain/WorkItem/commands/AcceptProposal.command"
import * as Reject from "@inventory/knowledge-domain/WorkItem/commands/RejectProposal.command"
import * as Submit from "@inventory/knowledge-domain/WorkItem/commands/SubmitProposal.command"
import * as Withdraw from "@inventory/knowledge-domain/WorkItem/commands/WithdrawPublication.command"
import { Proposal } from "@inventory/knowledge-domain/WorkItem/values/Proposal.value"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"
import { Ruler } from "@inventory/knowledge-domain/WorkItem/values/Ruler.value"
import { SessionLabel } from "@inventory/knowledge-domain/WorkItem/values/SessionLabel.value"
import { Signed } from "@inventory/knowledge-domain/WorkItem/values/Signed.value"

const Identity = LiteralKit([
  "AdminAgent",
  "EditorAgent",
  "ViewerAgent",
  "Viewer",
  "Editor",
  "Benjamin",
  "OtherAdmin",
  "OtherOrganization"
])
type Identity = typeof Identity.Type
const Action = LiteralKit(["SubmitProposal", "AcceptProposal", "RejectProposal", "WithdrawPublication"])
type Action = typeof Action.Type

interface Request {
  readonly action: Action
  readonly id: string
  readonly head: number
  readonly actor: Identity
  readonly proposalId: string
  readonly reason: Reason
  readonly item: WorkItemRef
  readonly evidence: EvidenceRef
  readonly note?: string
  readonly agentName: string
  readonly harness: string
  readonly model: string
  readonly state: "Blocked" | "Cleared"
  readonly correction?: "Changed" | number
  readonly start: number
  readonly probe?: ProbeAnswer | "GoalDone"
  readonly recheck?: number
  readonly now: number
  readonly openedAt: number
  readonly returnReason: ReturnReason
  readonly ruler: Identity
  readonly wrongDigest?: boolean
  readonly signature?: "missing" | "head" | "digest" | "organization" | "ruling" | "command" | "item" | "proposal"
}

interface Observation {
  readonly events: ReadonlyArray<string>
  readonly result: string
  readonly receipt: unknown
  readonly head: number
  readonly pending: ReadonlyArray<string>
  readonly ruled: ReadonlyArray<string>
  readonly versions: ReadonlyArray<string>
  readonly status: string
  readonly recordedAt?: number
  readonly openedAt?: number
  readonly selfAccepted?: boolean
}

export const organizationId = OrganizationId.make("org_prairie")
const other = OrganizationId.make("org_northline")
export const item = WorkItemRef.make("goals/t-17#1")
const otherItem = WorkItemRef.make("goals/t-17#2")
const unknownDigest = Digest.make(Str.repeat("0", 64))
export const evidence = EvidenceRef.make({
  pointer: Pointer.cases.PullRequest.make({ number: 704, head: Str.repeat("b", 40) }),
  digest: O.none(),
  authorship: "Independent"
})

export const steps = A.map([1, 2, 3, 4, 5], (number) => ({
  organizationId,
  item: WorkItemRef.make(`goals/t-17#${number}`)
}))
export const currentDigest = Digest.make(Str.repeat("a", 64))
export const submit = {
  item,
  agentName: "Assistant",
  evidence,
  harness: "Codex",
  model: "A",
  action: "SubmitProposal",
  reason: Reason.cases.WaitsOnPullRequest.make({ number: 704 }),
  now: 18,
  openedAt: 12,
  returnReason: "WrongStep",
  ruler: "Benjamin",
  id: "submit",
  head: 0,
  actor: "EditorAgent",
  proposalId: "p1",
  state: "Blocked",
  start: 10
} as const
export const accept = {
  ...submit,
  action: "AcceptProposal",
  now: 19,
  id: "accept",
  head: 0,
  actor: "Benjamin",
  proposalId: "p1"
} as const
export const reject = { ...accept, action: "RejectProposal", id: "reject" } as const
export const withdraw = { ...accept, action: "WithdrawPublication", id: "withdraw", head: 1, openedAt: 11 } as const
export const published = [submit, accept] as const
export const clear = {
  ...submit,
  id: "clear",
  proposalId: "p2",
  head: 1,
  correction: "Changed",
  start: 12,
  state: "Cleared"
} as const
export const approve = { ...accept, id: "approve", proposalId: "p2", head: 1 } as const

const memberRole = (name: Identity) => {
  if (name === "Viewer") return "viewer"
  if (name === "Editor" || name === "EditorAgent") return "editor"
  return "admin"
}
export const identity = (name: Identity) =>
  Actor.make({
    organizationId: name === "OtherOrganization" ? other : organizationId,
    memberId: MemberId.make(name),
    role: memberRole(name),
    agent: Str.endsWith(name, "Agent")
      ? O.some(
          AgentRun.make({
            agent: "Assistant",
            maxRole: name === "ViewerAgent" ? "viewer" : name === "AdminAgent" ? "admin" : "editor"
          })
        )
      : O.none()
  })
const rechecker = Actor.make({
  organizationId,
  memberId: MemberId.make("system"),
  role: "editor",
  agent: O.some(AgentRun.make({ agent: "Recheck", maxRole: "editor" }))
})
const dependency = Probe.cases.PullRequestState.make({ number: 704, is: "Merged" })
export const goalDone = Probe.cases.GoalDone.make({ goal: "forms" })
const probesFor = (request: Request) => {
  const observation = O.fromUndefinedOr(request.probe)
  return observation.pipe(
    O.map((answer) => {
      const probe = answer === "GoalDone" ? goalDone : dependency
      return ProbeResult.make({
        probe,
        answer: answer === "GoalDone" ? "Holds" : answer,
        at: DateTime.makeUnsafe(request.now)
      })
    }),
    O.toArray
  )
}
const actorFor = (request: Request) => {
  const actor = identity(request.actor)
  return Actor.make({
    organizationId: actor.organizationId,
    memberId: actor.memberId,
    role: actor.role,
    agent: O.map(actor.agent, (run) => AgentRun.make({ agent: request.agentName, maxRole: run.maxRole }))
  })
}
const submission = (request: Request) => {
  const actor = actorFor(request)
  const memberId = actor.memberId
  const target = O.fromUndefinedOr(request.recheck)
  const proposer = O.match(target, {
    onSome: (against) =>
      Proposer.cases.Recheck.make({
        against,
        result: ProbeResult.make({
          probe: request.probe === "GoalDone" ? goalDone : dependency,
          answer: request.state === "Cleared" ? "Holds" : "Fails",
          at: DateTime.makeUnsafe(request.now)
        })
      }),
    onNone: () =>
      O.match(actor.agent, {
        onNone: () => Proposer.cases.Person.make({ memberId }),
        onSome: (run) =>
          Proposer.cases.Agent.make({
            memberId,
            agent: run.agent,
            session: O.some(SessionLabel.make({ harness: request.harness, session: request.id })),
            model: O.some(request.model)
          })
      })
  })
  const correction = O.map(O.fromUndefinedOr(request.correction), (change) =>
    change === "Changed" ? Correction.cases.Changed.make({}) : Correction.cases.Refuted.make({ refutes: change })
  )
  return Submit.Command.make({
    organizationId,
    item: request.item,
    head: request.head,
    proposalId: ProposalId.make(request.proposalId),
    state: request.state,
    reason: request.reason,
    validFrom: DateTime.makeUnsafe(request.start),
    correction,
    support: [request.evidence],
    probes: probesFor(request),
    proposer,
    note: O.fromUndefinedOr(request.note)
  })
}

const signingContext = (request: Request) => {
  const fault = request.signature
  return {
    organizationId: fault === "organization" ? other : organizationId,
    head: fault === "head" ? request.head + 1 : request.head,
    commandId: fault === "command" ? "unrelated" : request.id
  }
}

const signedAction = (request: Request) => {
  const acceptRequested = request.action === "AcceptProposal"
  const invert = request.signature === "ruling" && request.action !== "WithdrawPublication"
  return acceptRequested !== invert ? "Accept" : "Reject"
}

const signatureFor = (request: Request) => (digest: Digest) => {
  const fault = request.signature
  if (fault === "missing") return O.none()
  const context = signingContext(request)
  const signedDigest = Result.getOrThrow(
    rulingDigest(
      request.action === "WithdrawPublication" && fault !== "ruling"
        ? { ...context, ruling: "Withdraw", item: fault === "item" ? otherItem : request.item }
        : {
            ...context,
            ruling: signedAction(request),
            proposalId: ProposalId.make(fault === "proposal" ? "p1" : request.proposalId),
            proposalDigest: fault === "digest" ? unknownDigest : digest
          }
    )
  )
  return O.some(Signed.make({ keyId: KeyId.make("review-key"), digest: signedDigest }))
}

const ruling = (request: Request) => (digest: Digest) => {
  const signer = identity(request.ruler)
  const ruler = Ruler.make({
    memberId: signer.memberId,
    role: signer.role,
    agent: signer.agent,
    signed: signatureFor(request)(digest)
  })
  const base = {
    organizationId,
    item: request.item,
    head: request.head,
    ruler,
    openedAt: DateTime.makeUnsafe(request.openedAt)
  }
  if (request.action === "WithdrawPublication") return Withdraw.Command.make(base)
  const review = { ...base, proposalId: ProposalId.make(request.proposalId), digest }
  return request.action === "AcceptProposal"
    ? Accept.Command.make({ ...review, probes: probesFor(request) })
    : Reject.Command.make({ ...review, returnReason: request.returnReason })
}

/** Replay a pending clearance admitted before the dependency rules changed. */
export const reviewLegacy = Effect.fnUntraced(function* (input: Reason | Published): Effect.fn.Return<string> {
  const historical = S.is(Published)(input)
  const claim = submission(
    historical
      ? { ...clear, head: 2, start: 11, correction: 2, probe: "Holds", proposalId: "p3" }
      : { ...submit, reason: input, state: "Cleared", probe: "GoalDone" }
  )
  const digest = validatedProposalDigest(claim)
  const proposal = Proposal.make({ ...claim, digest, submittedAt: DateTime.makeUnsafe(submit.now) })
  const pending = HashMap.make([proposal.proposalId, proposal])
  const state = historical
    ? Published.make(Struct.assign(input, { pending }))
    : Unpublished.make({
        organizationId: O.some(organizationId),
        item: O.some(item),
        pending: O.some(pending)
      })
  const decision = ruling({ ...accept, proposalId: claim.proposalId, head: claim.head })(digest)
  const cmd = Accept.Command.make({
    organizationId,
    item,
    head: claim.head,
    ruler: decision.ruler,
    openedAt: decision.openedAt,
    proposalId: proposal.proposalId,
    digest,
    probes: claim.probes
  })
  return yield* Accept.decide({ state, cmd, ctx: { commandId: accept.id, now: DateTime.makeUnsafe(accept.now) } }).pipe(
    Effect.provideService(CurrentActor, identity("Benjamin")),
    Effect.match({
      onFailure: (error) => error._tag,
      onSuccess: () => "Committed"
    })
  )
})

// Each story owns its host, clock and submission receipts. Only the model remembers command ids.
export const openHost = Effect.gen(function* () {
  let now = 0
  let digests = HashMap.empty<string, Digest>()
  let versions = HashMap.empty<string, number>()
  let receipts: ReadonlyArray<{ readonly stream: string; readonly version: number }> = []
  const memory = InMemory.make({ manual: true, now: () => now })
  const model = yield* Layer.build(
    Knowledge.layer(
      knowledgeMemory({
        steps,
        probes: [],
        evidence: [
          {
            organizationId,
            pointer: evidence.pointer,
            digest: currentDigest,
            excerpt: "The dependency merged.",
            author: O.none()
          }
        ]
      })
    ).pipe(Layer.provide(memory.layer))
  )
  const client = Context.get(model, WorkItem)
  const send = Effect.fnUntraced(function* (request: Request): Effect.fn.Return<Observation> {
    now = request.now
    const ref = WorkItem.ref(`${organizationId}/${request.item}`)
    const recheck = O.fromUndefinedOr(request.recheck)
    const actor = O.match(recheck, {
      onNone: () => actorFor(request),
      onSome: () => rechecker
    })
    const receiptDigest =
      request.wrongDigest === true ? O.none<Digest>() : HashMap.get(digests, `${request.item}/${request.proposalId}`)
    // A review of an unknown proposal still needs a signed digest to reach the lookup.
    const command =
      request.action === "SubmitProposal"
        ? submission(request)
        : O.match(receiptDigest, {
            onNone: () => ruling(request)(unknownDigest),
            onSome: ruling(request)
          })
    const outcome = yield* client
      .send(command, { commandId: request.id })
      .pipe(Effect.provideService(CurrentActor, actor), Effect.result)
    const state = yield* client.get(ref)
    const observed = Result.match(outcome, {
      onFailure: (error) => ({ result: error._tag, events: A.empty<string>(), receipt: O.none() }),
      onSuccess: (receipt) => {
        const events = !versions.pipe(
          HashMap.get(receipt.stream),
          O.exists((seen) => seen >= receipt.version)
        )
          ? A.map(receipt.events, Struct.get("_tag"))
          : A.empty<string>()
        if (A.isArrayNonEmpty(events)) {
          versions = HashMap.set(versions, receipt.stream, receipt.version)
          receipts = [{ stream: receipt.stream, version: receipt.version }]
        }
        for (const event of receipt.events)
          if ("proposal" in event)
            digests = HashMap.set(digests, `${request.item}/${event.proposal.proposalId}`, event.proposal.digest)
        return { result: "Committed", events, receipt }
      }
    })
    const publication = WorkItemState.guards.Unpublished(state)
      ? { versions: A.empty<string>() }
      : {
          versions: A.map(state.versions, (v) => v.state),
          selfAccepted: isSelfAccepted(A.lastNonEmpty(state.versions)),
          recordedAt: DateTime.toEpochMillis(A.lastNonEmpty(state.versions).recordedAt)
        }
    const withdrawal = WorkItemState.guards.Withdrawn(state)
      ? { openedAt: DateTime.toEpochMillis(state.withdrawal.openedAt) }
      : {}
    const review = reviewOf(state)
    return {
      ...observed,
      ...publication,
      ...withdrawal,
      status: state.status,
      head: state.head,
      pending: review.pending.pipe(HashMap.keys, A.fromIterable),
      ruled: A.fromIterable(review.ruled)
    }
  })
  return { model, send, drain: memory.control.drain, receipts: () => receipts }
})
export const openStory = Effect.map(openHost, (host) => host.send)

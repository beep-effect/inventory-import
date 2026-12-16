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
import * as Str from "effect/String"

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
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { Actor, CurrentActor } from "@inventory/knowledge-domain/Actor/Actor.context"
import { Knowledge } from "@inventory/knowledge-domain/Knowledge.model"
import { rulingDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"
import { isSelfAccepted } from "@inventory/knowledge-domain/WorkItem/Separation.rules"
import { WorkItem } from "@inventory/knowledge-domain/WorkItem/WorkItem.aggregate"
import { WorkItemState } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"
import * as Accept from "@inventory/knowledge-domain/WorkItem/commands/AcceptProposal.command"
import * as Reject from "@inventory/knowledge-domain/WorkItem/commands/RejectProposal.command"
import * as Submit from "@inventory/knowledge-domain/WorkItem/commands/SubmitProposal.command"
import * as Withdraw from "@inventory/knowledge-domain/WorkItem/commands/WithdrawPublication.command"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"
import { Ruler } from "@inventory/knowledge-domain/WorkItem/values/Ruler.value"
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
  readonly pullRequest: number
  readonly state: "Blocked" | "Cleared"
  readonly correction?: "Changed" | number
  readonly start: number
  readonly probe?: ProbeAnswer | "GoalDone"
  readonly recheck?: number
  readonly now: number
  readonly openedAt: number
  readonly ruler: Identity
  readonly wrongDigest?: boolean
  readonly signature?: "missing" | "head" | "digest" | "organization" | "ruling" | "command" | "item"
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

export const submit = {
  action: "SubmitProposal",
  pullRequest: 704,
  now: 18,
  openedAt: 12,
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

const organizationId = OrganizationId.make("org_prairie")
const other = OrganizationId.make("org_northline")
const item = WorkItemRef.make("goals/t-17#1")
const otherItem = WorkItemRef.make("goals/t-17#2")
const unknownDigest = Digest.make(Str.repeat("0", 64))
const memberRole = (name: Identity) => {
  if (name === "Viewer") return "viewer"
  if (name === "Editor" || name === "EditorAgent") return "editor"
  return "admin"
}
const identity = (name: Identity) =>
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
const evidence = EvidenceRef.make({
  pointer: Pointer.cases.PullRequest.make({ number: 704, head: Str.repeat("b", 40) }),
  digest: O.none(),
  authorship: "Independent"
})
const probesFor = (request: Request) => {
  const observation = O.fromUndefinedOr(request.probe)
  return observation.pipe(
    O.map((answer) => {
      const probe = answer === "GoalDone" ? Probe.cases.GoalDone.make({ goal: "forms" }) : dependency
      return ProbeResult.make({
        probe,
        answer: answer === "GoalDone" ? "Holds" : answer,
        at: DateTime.makeUnsafe(request.now)
      })
    }),
    O.toArray
  )
}
const submission = (request: Request) => {
  const actor = identity(request.actor)
  const memberId = actor.memberId
  const target = O.fromUndefinedOr(request.recheck)
  const proposer = O.match(target, {
    onSome: (against) =>
      Proposer.cases.Recheck.make({
        against,
        result: ProbeResult.make({ probe: dependency, answer: "Fails", at: DateTime.makeUnsafe(request.now) })
      }),
    onNone: () =>
      O.match(actor.agent, {
        onNone: () => Proposer.cases.Person.make({ memberId }),
        onSome: (run) => Proposer.cases.Agent.make({ memberId, agent: run.agent, session: O.none(), model: O.none() })
      })
  })
  const correction = O.map(O.fromUndefinedOr(request.correction), (change) =>
    change === "Changed" ? Correction.cases.Changed.make({}) : Correction.cases.Refuted.make({ refutes: change })
  )
  return Submit.Command.make({
    organizationId,
    item,
    head: request.head,
    proposalId: ProposalId.make(request.proposalId),
    state: request.state,
    reason: Reason.cases.WaitsOnPullRequest.make({ number: request.pullRequest }),
    validFrom: DateTime.makeUnsafe(request.start),
    correction,
    support: [evidence],
    probes: probesFor(request),
    proposer,
    note: O.none()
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
        ? { ...context, ruling: "Withdraw", item: fault === "item" ? otherItem : item }
        : { ...context, ruling: signedAction(request), proposalDigest: fault === "digest" ? unknownDigest : digest }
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
  const base = { organizationId, item, head: request.head, ruler, openedAt: DateTime.makeUnsafe(request.openedAt) }
  if (request.action === "WithdrawPublication") return Withdraw.Command.make(base)
  const review = { ...base, proposalId: ProposalId.make(request.proposalId), digest }
  return request.action === "AcceptProposal"
    ? Accept.Command.make({ ...review, probes: probesFor(request) })
    : Reject.Command.make({ ...review, returnReason: "WrongStep" })
}

// Each story owns its host, clock and submission receipts. Only the model remembers command ids.
export const openStory = Effect.gen(function* () {
  let now = 0
  let digests = HashMap.empty<string, Digest>()
  let streamVersion = 0
  const memory = InMemory.make({ manual: true, now: () => now })
  const model = yield* Layer.build(Knowledge.layer(Layer.empty).pipe(Layer.provide(memory.layer)))
  const client = Context.get(model, WorkItem)
  const ref = WorkItem.ref(`${organizationId}/${item}`)
  return Effect.fnUntraced(function* (request: Request): Effect.fn.Return<Observation> {
    now = request.now
    const recheck = O.fromUndefinedOr(request.recheck)
    const actor = O.match(recheck, {
      onNone: () => identity(request.actor),
      onSome: () => rechecker
    })
    const receiptDigest = request.wrongDigest === true ? O.none<Digest>() : HashMap.get(digests, request.proposalId)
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
        const events =
          receipt.version > streamVersion ? A.map(receipt.events, (event) => event._tag) : A.empty<string>()
        streamVersion = Math.max(streamVersion, receipt.version)
        for (const event of receipt.events)
          if ("proposal" in event) digests = HashMap.set(digests, event.proposal.proposalId, event.proposal.digest)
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
    return {
      ...observed,
      ...publication,
      ...withdrawal,
      status: state.status,
      head: state.head,
      pending: state.pending.pipe(HashMap.keys, A.fromIterable),
      ruled: A.fromIterable(state.ruled)
    }
  })
})

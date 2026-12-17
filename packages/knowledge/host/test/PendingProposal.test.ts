/**
 * The signing page's read on the site: the pending proposal the model read for the caller the credential names, never
 * an organization the body names; a proposal not waiting answered as the work-item read answers an unknown step; a
 * caller the model will not let rule refused 403; and a body with no proposal id refused before the model is asked.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import type { KnowledgeCredentialsShape } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { KnowledgeCredentials } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { Authorship } from "@inventory/knowledge-contract/values/Authorship.value"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import type { GetPendingProposalInput } from "@inventory/knowledge-contract/values/GetPendingProposalInput.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import { KnowledgeCaller } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { RulingToSign } from "@inventory/knowledge-contract/values/RulingToSign.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { EvidenceReaderMemory } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.memory"
import type { KnowledgeCommandsShape } from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import { KnowledgeCommands } from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import { ProbeReaderMemory } from "@inventory/knowledge-domain/WorkItem/ProbeReader.memory"
import { NotPermitted } from "@inventory/knowledge-domain/WorkItem/WorkItem.rejection"
import { KnowledgeRoutes, knowledgePaths } from "@inventory/knowledge-host/KnowledgeRoutes"

import type { RouteCallFailed } from "./routeCall.ts"
import { routeCalled } from "./routeCall.ts"

const organizationId = OrganizationId.make("org-sign")
const person = KnowledgeCaller.cases.Person.make({
  organizationId,
  memberId: MemberId.make("member-sign"),
  role: Role.Enum.admin
})

const credentials = Layer.sync(KnowledgeCredentials, () => {
  const identify: KnowledgeCredentialsShape["identify"] = () => Effect.succeed(person)
  const signedBy: KnowledgeCredentialsShape["signedBy"] = () => Effect.succeed(KeyId.make("unused"))
  return KnowledgeCredentials.of({ identify, signedBy })
})

const proposalDigest = Digest.make(Str.repeat("4", 64))
const pending = PendingProposalAnswer.cases.Pending.make({
  item: WorkItemRef.make("goals/knowledge-surfaces#6"),
  proposalId: ProposalId.make("p-sign"),
  state: BlockerState.Enum.Blocked,
  reason: Reason.cases.WaitsOnPullRequest.make({ number: 704 }),
  validFrom: DateTime.makeUnsafe("2026-12-02T10:00:00.000Z"),
  correction: O.none(),
  support: [
    EvidenceRef.make({
      pointer: Pointer.cases.PullRequest.make({ number: 704, head: Str.repeat("b", 40) }),
      digest: O.some(Digest.make(Str.repeat("5", 64))),
      authorship: Authorship.Enum.SelfSourced
    })
  ],
  probes: [
    ProbeResult.make({
      probe: Probe.cases.PullRequestState.make({ number: 704, is: "Merged" }),
      answer: "Fails",
      at: DateTime.makeUnsafe("2026-12-02T10:05:00.000Z")
    })
  ],
  digest: proposalDigest,
  head: 0,
  openedAt: DateTime.makeUnsafe("2026-12-17T09:00:00.000Z"),
  independent: false,
  accept: RulingToSign.make({ commandId: "accept:p-sign@0", digest: Digest.make(Str.repeat("6", 64)) }),
  reject: RulingToSign.make({ commandId: "reject:p-sign@0", digest: Digest.make(Str.repeat("7", 64)) })
})

const notInThisTest = () => Effect.die(Invariant.make({ message: "Only the pending-proposal read is called here" }))

/** One read the routes sent the model: who asked and for what. */
interface Asked {
  readonly caller: KnowledgeCaller
  readonly input: GetPendingProposalInput
}

const readingCommands = (call: {
  readonly asked: Ref.Ref<ReadonlyArray<Asked>>
  readonly answer: Effect.Effect<PendingProposalAnswer, NotPermitted | StorageUnavailable>
}) =>
  Layer.sync(KnowledgeCommands, () => {
    const pendingProposal: KnowledgeCommandsShape["pendingProposal"] = Effect.fn("ReadingCommands.pendingProposal")(
      function* (read: Asked): Effect.fn.Return<PendingProposalAnswer, NotPermitted | StorageUnavailable> {
        yield* Ref.update(call.asked, A.append(read))
        return yield* call.answer
      }
    )
    const submit: KnowledgeCommandsShape["submit"] = notInThisTest
    const accept: KnowledgeCommandsShape["accept"] = notInThisTest
    const reject: KnowledgeCommandsShape["reject"] = notInThisTest
    const withdraw: KnowledgeCommandsShape["withdraw"] = notInThisTest
    const workItem: KnowledgeCommandsShape["workItem"] = notInThisTest
    return KnowledgeCommands.of({ submit, accept, reject, withdraw, workItem, pendingProposal })
  })

/** What a refused read answers: the refusal's name and, for a credential's refusal, which check refused it. */
class Refusal extends S.Opaque<Refusal, { readonly brand: unique symbol }>()(
  S.Struct({
    refused: S.String,
    reason: S.String.pipe(S.OptionFromOptionalKey)
  })
) {
  static readonly decodeEffect = S.decodeEffect(S.fromJsonString(this))
}

const decodeAnswer = S.decodeEffect(S.fromJsonString(PendingProposalAnswer))

const read = Effect.fn("PendingProposalTest.read")(function* (call: {
  readonly body: string
  readonly answer: Effect.Effect<PendingProposalAnswer, NotPermitted | StorageUnavailable>
}): Effect.fn.Return<
  { readonly status: number; readonly text: string; readonly asked: ReadonlyArray<Asked> },
  RouteCallFailed
> {
  const asked = yield* Ref.make<ReadonlyArray<Asked>>([])
  const mounted = KnowledgeRoutes.pipe(
    Layer.provide(
      Layer.mergeAll(
        credentials,
        readingCommands({ asked, answer: call.answer }),
        EvidenceReaderMemory([]),
        ProbeReaderMemory([])
      )
    )
  )
  const reply = yield* routeCalled({ mounted, path: knowledgePaths.pendingProposal, headers: {}, body: call.body })
  const sent = yield* Ref.get(asked)
  return { status: reply.status, text: reply.text, asked: sent }
})

it.effect(
  "answers the pending proposal read for the credential's caller, whatever organization the body names",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RouteCallFailed | S.SchemaError> {
    const result = yield* read({
      body: '{"proposalId":"p-sign","organizationId":"org-elsewhere"}',
      answer: Effect.succeed(pending)
    })
    expect(result.status).toBe(200)
    const answer = yield* decodeAnswer(result.text)
    expect(answer).toEqual(pending)
    expect(A.map(result.asked, (asked) => ({ caller: asked.caller, proposalId: asked.input.proposalId }))).toEqual([
      { caller: person, proposalId: "p-sign" }
    ])
  })
)

it.effect(
  "answers a proposal that is not waiting as the work-item read answers an unknown step: found, with nothing to sign",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RouteCallFailed | S.SchemaError> {
    const result = yield* read({
      body: '{"proposalId":"p-ruled"}',
      answer: Effect.succeed(PendingProposalAnswer.cases.NotPending.make({}))
    })
    expect(result.status).toBe(200)
    const answer = yield* decodeAnswer(result.text)
    expect(answer).toEqual(PendingProposalAnswer.cases.NotPending.make({}))
  })
)

it.effect(
  "refuses a caller the model will not let rule with 403 NotPermitted",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RouteCallFailed | S.SchemaError> {
    const result = yield* read({ body: '{"proposalId":"p-sign"}', answer: Effect.fail(NotPermitted.make({})) })
    expect(result.status).toBe(403)
    const refusal = yield* Refusal.decodeEffect(result.text)
    expect(refusal.refused).toBe("NotPermitted")
  })
)

it.effect(
  "refuses a body with no proposal id as unreadable, before the model is asked",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RouteCallFailed | S.SchemaError> {
    const result = yield* read({ body: "{}", answer: Effect.succeed(pending) })
    expect(result.status).toBe(400)
    const refusal = yield* Refusal.decodeEffect(result.text)
    expect({ refused: refusal.refused, reason: refusal.reason }).toEqual({
      refused: "KnowledgeRefused",
      reason: O.some("UnreadableBody")
    })
    expect(A.isReadonlyArrayEmpty(result.asked)).toBe(true)
  })
)

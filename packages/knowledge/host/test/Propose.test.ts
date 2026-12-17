/**
 * The Propose route trusts only what it read itself: a body's authorship labels, digests and proposer are ignored,
 * each cited pointer is opened and labelled from its excerpt's author, and one unreadable pointer refuses the claim
 * before anything reaches the model.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpRouter from "effect/http/HttpRouter"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"
import type { KnowledgeCredentialsShape } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { KnowledgeCredentials } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { ProposePayload, ReportedSession } from "@inventory/knowledge-contract/Propose.payload"
import { Authorship } from "@inventory/knowledge-contract/values/Authorship.value"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import { KnowledgeCaller } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { EvidenceReaderMemory } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.memory"
import type {
  KnowledgeCommandsShape,
  Sent,
  Submitted
} from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import { KnowledgeCommands } from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import { ProbeReaderMemory } from "@inventory/knowledge-domain/WorkItem/ProbeReader.memory"
import type * as Submit from "@inventory/knowledge-domain/WorkItem/commands/SubmitProposal.command"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"
import { KnowledgeRoutes, knowledgePaths } from "@inventory/knowledge-host/KnowledgeRoutes"

class RouteCallFailed extends S.TaggedError<RouteCallFailed, { readonly brand: unique symbol }>()("RouteCallFailed", {
  step: S.String.annotateKey({ description: "Which step of the call failed." })
}) {}

const organizationId = OrganizationId.make("org-propose")
const memberId = MemberId.make("member-propose")
const agentSession = "session-propose"
const headCommit = Str.repeat("a", 40)

const unknownAuthor = Pointer.cases.PullRequest.make({ number: 1, head: headCommit })
const sameSession = Pointer.cases.PullRequest.make({ number: 2, head: headCommit })
const otherAuthor = Pointer.cases.PullRequest.make({ number: 3, head: headCommit })
const unreadable = Pointer.cases.PullRequest.make({ number: 9, head: headCommit })

const unknownDigest = Digest.make(Str.repeat("1", 64))
const sameDigest = Digest.make(Str.repeat("2", 64))
const otherDigest = Digest.make(Str.repeat("3", 64))
const craftedDigest = Digest.make(Str.repeat("f", 64))

const excerpts = EvidenceReaderMemory([
  { organizationId, pointer: unknownAuthor, excerpt: "no author", digest: unknownDigest, author: O.none() },
  {
    organizationId,
    pointer: sameSession,
    excerpt: "by this session",
    digest: sameDigest,
    author: O.some(agentSession)
  },
  { organizationId, pointer: otherAuthor, excerpt: "by another", digest: otherDigest, author: O.some("session-other") }
])

const agentCaller = KnowledgeCaller.cases.Agent.make({
  organizationId,
  memberId,
  role: Role.Enum.editor,
  run: AgentRun.make({ agent: "Claude", maxRole: Role.Enum.editor })
})

const credentials = Layer.sync(KnowledgeCredentials, () => {
  const identify: KnowledgeCredentialsShape["identify"] = () => Effect.succeed(agentCaller)
  const signedBy: KnowledgeCredentialsShape["signedBy"] = () => Effect.succeed(KeyId.make("unused"))
  return KnowledgeCredentials.of({ identify, signedBy })
})

const notInThisTest = () => Effect.die(Invariant.make({ message: "Only Propose is called in this test" }))

const recordingCommands = (sent: Ref.Ref<ReadonlyArray<Submit.Command>>) =>
  Layer.sync(KnowledgeCommands, () => {
    const submit: KnowledgeCommandsShape["submit"] = Effect.fn("RecordingCommands.submit")(function* (
      call: Sent<Submit.Command>
    ): Effect.fn.Return<Submitted> {
      yield* Ref.update(sent, A.append(call.command))
      return { proposalId: call.command.proposalId, digest: craftedDigest }
    })
    const accept: KnowledgeCommandsShape["accept"] = notInThisTest
    const reject: KnowledgeCommandsShape["reject"] = notInThisTest
    const withdraw: KnowledgeCommandsShape["withdraw"] = notInThisTest
    const workItem: KnowledgeCommandsShape["workItem"] = notInThisTest
    const myProposals: KnowledgeCommandsShape["myProposals"] = notInThisTest
    return KnowledgeCommands.of({ submit, accept, reject, withdraw, workItem, myProposals })
  })

/** A cited source as a crafted body sends it: with an authorship label and a digest the route must ignore. */
class CraftedSource extends S.Opaque<CraftedSource, { readonly brand: unique symbol }>()(
  S.Struct({
    pointer: Pointer.annotateKey({ description: "Cited location." }),
    authorship: Authorship.annotateKey({ description: "A label the caller claims." }),
    digest: Digest.annotateKey({ description: "A digest the caller claims." })
  })
) {}

/** A Propose body with a crafted proposer and crafted labels on every source. */
class CraftedBody extends S.Opaque<CraftedBody, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ProposePayload.fields,
    support: S.NonEmptyArray(CraftedSource),
    proposer: Proposer
  })
) {
  static readonly encodeEffect = S.encodeEffect(S.fromJsonString(this))
}

/** What the route answers: a submitted claim, or the name of a refusal. */
class RouteAnswer extends S.Opaque<RouteAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    proposalId: S.String.pipe(S.OptionFromOptionalKey),
    refused: S.String.pipe(S.OptionFromOptionalKey)
  })
) {
  static readonly decodeEffect = S.decodeEffect(S.fromJsonString(this))
}

const bodyCiting = (pointers: A.NonEmptyReadonlyArray<Pointer>) =>
  CraftedBody.encodeEffect(
    CraftedBody.make({
      item: WorkItemRef.make("goals/knowledge-surfaces#4"),
      proposalId: ProposalId.make("p-crafted"),
      state: BlockerState.Enum.Blocked,
      reason: Reason.cases.WaitsOnBenjamin.make({}),
      validFrom: DateTime.makeUnsafe("2026-12-01T00:00:00.000Z"),
      correction: O.none(),
      support: A.map(pointers, (pointer) =>
        CraftedSource.make({ pointer, authorship: Authorship.Enum.Independent, digest: craftedDigest })
      ),
      probes: [],
      head: 0,
      note: O.none(),
      session: O.some(ReportedSession.make({ harness: "claude-code", session: agentSession })),
      model: O.some("claude-opus-5-5"),
      proposer: Proposer.cases.Person.make({ memberId: MemberId.make("someone-else") })
    })
  )

const proposed = Effect.fn("ProposeTest.proposed")(function* (call: {
  readonly pointers: A.NonEmptyReadonlyArray<Pointer>
}): Effect.fn.Return<
  { readonly status: number; readonly answer: RouteAnswer; readonly sent: ReadonlyArray<Submit.Command> },
  RouteCallFailed | S.SchemaError
> {
  const sent = yield* Ref.make<ReadonlyArray<Submit.Command>>([])
  const mounted = KnowledgeRoutes.pipe(
    Layer.provide(Layer.mergeAll(credentials, recordingCommands(sent), excerpts, ProbeReaderMemory([])))
  )
  const body = yield* bodyCiting(call.pointers)
  return yield* Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(mounted, { disableLogger: true })),
    Effect.fnUntraced(function* ({
      handler
    }): Effect.fn.Return<
      { readonly status: number; readonly answer: RouteAnswer; readonly sent: ReadonlyArray<Submit.Command> },
      RouteCallFailed | S.SchemaError
    > {
      const response = yield* Effect.tryPromise({
        try: () =>
          handler(
            new Request(`http://localhost${knowledgePaths.propose}`, {
              method: "POST",
              headers: { "content-type": "application/json", authorization: "Bearer token" },
              body
            })
          ),
        catch: () => RouteCallFailed.make({ step: "handle" })
      })
      const text = yield* Effect.tryPromise({
        try: () => response.text(),
        catch: () => RouteCallFailed.make({ step: "read" })
      })
      const answer = yield* RouteAnswer.decodeEffect(text)
      const commands = yield* Ref.get(sent)
      return { status: response.status, answer, sent: commands }
    }),
    ({ dispose }) => Effect.promise(() => dispose())
  )
})

it.effect(
  "labels each source from the excerpt it read, keeps the read digests and the credential's proposer",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RouteCallFailed | S.SchemaError> {
    const result = yield* proposed({ pointers: [unknownAuthor, sameSession, otherAuthor] })
    expect(result.status).toBe(201)
    assertSome(result.answer.proposalId, "p-crafted")
    expect(A.length(result.sent)).toBe(1)
    const command = A.head(result.sent)
    assertSome(
      O.map(command, (sent) => A.map(sent.support, (source) => source.authorship)),
      [Authorship.Enum.AuthorUnknown, Authorship.Enum.SelfSourced, Authorship.Enum.Independent]
    )
    assertSome(
      O.map(command, (sent) => A.map(sent.support, (source) => source.digest)),
      [O.some(unknownDigest), O.some(sameDigest), O.some(otherDigest)]
    )
    assertSome(
      O.flatMap(command, (sent) =>
        Proposer.match(sent.proposer, {
          Person: () => O.none(),
          Agent: (agent) => O.some(agent.memberId),
          Recheck: () => O.none()
        })
      ),
      memberId
    )
  })
)

it.effect(
  "refuses a claim citing an unreadable pointer with EvidenceNotFound and sends nothing",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, RouteCallFailed | S.SchemaError> {
    const result = yield* proposed({ pointers: [unknownAuthor, unreadable] })
    expect(result.status).toBe(404)
    assertSome(result.answer.refused, "EvidenceNotFound")
    expect(A.isReadonlyArrayEmpty(result.sent)).toBe(true)
  })
)

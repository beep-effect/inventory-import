/**
 * A site Worker for the knowledge CLI and MCP tests, in process: one granted agent, a grant check that knows one token
 * and records each scope it is asked for, and a model that records each call it is sent. Nothing a route sends reaches
 * a real model.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import * as HttpRouter from "effect/http/HttpRouter"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"
import { KnowledgeRefused } from "@inventory/knowledge-contract/Knowledge.rejection"
import type { KnowledgeCredentialsShape } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { KnowledgeCredentials } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { KeyId } from "@inventory/knowledge-contract/values/KeyId.id"
import { KnowledgeCaller } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import type { KnowledgeNeed } from "@inventory/knowledge-contract/values/KnowledgeNeed.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import { EvidenceReaderMemory } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.memory"
import type { EvidenceReader } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.port"
import type { KnowledgeCommandsShape } from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import { KnowledgeCommands } from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import { ProbeReaderMemory } from "@inventory/knowledge-domain/WorkItem/ProbeReader.memory"
import type { ProbeReader } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"
import { MyProposalPage } from "@inventory/knowledge-domain/WorkItem/values/MyProposalPage.value"

/** The one token the grant check accepts. */
export const grantToken = "knowledge-test-token"

const organizationId = OrganizationId.make("org-knowledge-cli")

/** The pull request the test's claim cites: the site reads it. */
export const citedPullRequest = Pointer.cases.PullRequest.make({ number: 7, head: Str.repeat("c", 40) })

/** The digest the model answers a submitted claim with. */
export const receiptDigest = Digest.make(Str.repeat("d", 64))

/** What the model answers about a step: nothing is known of it. */
export const notKnown = WorkItemAnswer.cases.NotKnown.make({ sentence: "Nothing is published about this step." })

/** The page of the caller's own proposals the model answers: an empty one. */
export const emptyPage = MyProposalPage.make({ entries: [], cursor: O.none() })

const agentCaller = KnowledgeCaller.cases.Agent.make({
  organizationId,
  memberId: MemberId.make("member-knowledge-cli"),
  role: Role.Enum.editor,
  run: AgentRun.make({ agent: "Claude", maxRole: Role.Enum.editor })
})

/** The grant check: the one token is the agent, any other credential is refused; each scope asked is recorded. */
const credentials = (asked: Ref.Ref<ReadonlyArray<KnowledgeNeed>>) =>
  Layer.sync(KnowledgeCredentials, () => {
    const identify: KnowledgeCredentialsShape["identify"] = (call) =>
      Ref.update(asked, A.append(call.need)).pipe(
        Effect.andThen(
          O.contains(Headers.get(call.headers, "authorization"), `Bearer ${grantToken}`)
            ? Effect.succeed(agentCaller)
            : Effect.fail(KnowledgeRefused.make({ reason: "UnreadableGrant" }))
        )
      )
    const signedBy: KnowledgeCredentialsShape["signedBy"] = () =>
      Effect.fail(KnowledgeRefused.make({ reason: "ScopeMissing" }))
    return KnowledgeCredentials.of({ identify, signedBy })
  })

const notInThisTest = () => Effect.die(Invariant.make({ message: "A ruling is never sent in this test" }))

/** The model: each call it is sent is recorded as one line, and answered. */
const recordingCommands = (sent: Ref.Ref<ReadonlyArray<string>>) =>
  Layer.sync(KnowledgeCommands, () => {
    const record = (line: string) => Ref.update(sent, A.append(line))
    const submit: KnowledgeCommandsShape["submit"] = (call) =>
      record(`submit ${call.command.proposalId}`).pipe(
        Effect.as({ proposalId: call.command.proposalId, digest: receiptDigest })
      )
    const workItem: KnowledgeCommandsShape["workItem"] = (read) =>
      record(`work-item ${read.input.item}`).pipe(Effect.as(notKnown))
    const myProposals: KnowledgeCommandsShape["myProposals"] = (read) =>
      record(
        O.match(read.input.after, {
          onNone: () => "my-proposals",
          onSome: (after) => `my-proposals after ${after}`
        })
      ).pipe(Effect.as(emptyPage))
    const accept: KnowledgeCommandsShape["accept"] = notInThisTest
    const reject: KnowledgeCommandsShape["reject"] = notInThisTest
    const withdraw: KnowledgeCommandsShape["withdraw"] = notInThisTest
    return KnowledgeCommands.of({ submit, accept, reject, withdraw, workItem, myProposals })
  })

/**
 * The site's web handler, with `routes` mounted over the recording grant check and model, open for the scope of the
 * test.
 */
export const siteHandler = Effect.fnUntraced(function* (site: {
  readonly routes: Layer.Layer<
    never,
    never,
    HttpRouter.HttpRouter | KnowledgeCredentials | KnowledgeCommands | EvidenceReader | ProbeReader
  >
  readonly asked: Ref.Ref<ReadonlyArray<KnowledgeNeed>>
  readonly sent: Ref.Ref<ReadonlyArray<string>>
}): Effect.fn.Return<(request: Request) => Promise<Response>, never, Scope.Scope> {
  const excerpts = EvidenceReaderMemory([
    {
      organizationId,
      pointer: citedPullRequest,
      excerpt: "the cited pull request",
      digest: receiptDigest,
      author: O.none()
    }
  ])
  const mounted = site.routes.pipe(
    Layer.provide(
      Layer.mergeAll(credentials(site.asked), recordingCommands(site.sent), excerpts, ProbeReaderMemory([]))
    )
  )
  const web = yield* Effect.acquireRelease(
    Effect.sync(() => HttpRouter.toWebHandler(mounted, { disableLogger: true })),
    ({ dispose }) => Effect.promise(() => dispose())
  )
  return (request: Request) => web.handler(request)
})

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
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Role } from "@inventory/kernel/Role"
import { KnowledgeRefused } from "@inventory/knowledge-contract/Knowledge.rejection"
import type { KnowledgeCredentialsShape } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { KnowledgeCredentials } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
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
import type * as Submit from "@inventory/knowledge-domain/WorkItem/commands/SubmitProposal.command"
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

const notInThisTest = () => Effect.die(Invariant.make({ message: "A ruling is never sent in the knowledge tests" }))

/**
 * The model the knowledge host tests send to: each call is recorded as one line in `sent`, each submitted command
 * whole in `submitted`, and answered (a receipt, nothing known, an empty page). A ruling stops the test.
 */
export const recordingCommands = (recorded: {
  readonly sent: Ref.Ref<ReadonlyArray<string>>
  readonly submitted: Ref.Ref<ReadonlyArray<Submit.Command>>
}) =>
  Layer.sync(KnowledgeCommands, () => {
    const record = (line: string) => Ref.update(recorded.sent, A.append(line))
    const submit: KnowledgeCommandsShape["submit"] = (call) =>
      Ref.update(recorded.submitted, A.append(call.command)).pipe(
        Effect.andThen(record(`submit ${call.command.proposalId}`)),
        Effect.as({ proposalId: call.command.proposalId, digest: receiptDigest })
      )
    const workItem: KnowledgeCommandsShape["workItem"] = (read) =>
      record(`work-item ${read.input.item}`).pipe(Effect.as(notKnown))
    const myProposals: KnowledgeCommandsShape["myProposals"] = (read) =>
      read.input.after.pipe(
        O.match({
          onNone: () => "my-proposals",
          onSome: (after) => `my-proposals after ${after}`
        }),
        record,
        Effect.as(emptyPage)
      )
    const accept: KnowledgeCommandsShape["accept"] = notInThisTest
    const reject: KnowledgeCommandsShape["reject"] = notInThisTest
    const withdraw: KnowledgeCommandsShape["withdraw"] = notInThisTest
    const pendingProposal: KnowledgeCommandsShape["pendingProposal"] = notInThisTest
    return KnowledgeCommands.of({ submit, accept, reject, withdraw, workItem, myProposals, pendingProposal })
  })

/**
 * The site as an HTTP client: each request the client sends is served in process by `routes`, mounted over the
 * recording grant check and model, for the scope of the test. A request is never sent over a network.
 */
export const siteClient = Effect.fnUntraced(function* (site: {
  readonly routes: Layer.Layer<
    never,
    never,
    HttpRouter.HttpRouter | KnowledgeCredentials | KnowledgeCommands | EvidenceReader | ProbeReader
  >
  readonly asked: Ref.Ref<ReadonlyArray<KnowledgeNeed>>
  readonly sent: Ref.Ref<ReadonlyArray<string>>
}): Effect.fn.Return<HttpClient.HttpClient, never, Scope.Scope> {
  const excerpts = EvidenceReaderMemory([
    {
      organizationId,
      pointer: citedPullRequest,
      excerpt: "the cited pull request",
      digest: receiptDigest,
      author: O.none()
    }
  ])
  const submitted = yield* Ref.make<ReadonlyArray<Submit.Command>>([])
  const mounted = site.routes.pipe(
    Layer.provide(
      Layer.mergeAll(
        credentials(site.asked),
        recordingCommands({ sent: site.sent, submitted }),
        excerpts,
        ProbeReaderMemory([])
      )
    )
  )
  const app = yield* HttpRouter.toHttpEffect(mounted)
  return HttpClient.make((request) =>
    app.pipe(
      Effect.catchCause((cause) => HttpServerError.causeResponse(cause).pipe(Effect.map(([response]) => response))),
      Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromClientRequest(request)),
      Effect.scoped,
      Effect.map((response) => HttpClientResponse.fromWeb(request, HttpServerResponse.toWeb(response)))
    )
  )
})

/**
 * A client with no connection: every request fails before it leaves, as a transport failure.
 *
 * @category constants
 */
export const offline = HttpClient.make((request) =>
  Effect.fail(
    new HttpClientError.HttpClientError({
      reason: new HttpClientError.TransportError({ request, description: "The machine has no connection" })
    })
  )
)

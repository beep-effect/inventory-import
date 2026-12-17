/**
 * The knowledge routes on the site Worker: Propose, Accept, Reject, Withdraw, the work-item read and the read of a
 * pending proposal a person signs a ruling on. Each names its caller from the request's credential before it reads a
 * body, and sends the model a command built here, never one the caller wrote: a Propose route opens every cited
 * pointer itself and labels its authorship from what it read, so a label in the body is never trusted.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { Invariant } from "@inventory/kernel/Invariant"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeRefused, refusalStatus } from "@inventory/knowledge-contract/Knowledge.rejection"
import { KnowledgeCredentials } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import type { ProposedSource } from "@inventory/knowledge-contract/Propose.payload"
import { ProposePayload } from "@inventory/knowledge-contract/Propose.payload"
import { AcceptPayload, RejectPayload, WithdrawPayload } from "@inventory/knowledge-contract/Ruling.payload"
import type { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { EvidenceRef } from "@inventory/knowledge-contract/values/EvidenceRef.value"
import { GetPendingProposalInput } from "@inventory/knowledge-contract/values/GetPendingProposalInput.value"
import { GetWorkItemInput } from "@inventory/knowledge-contract/values/GetWorkItemInput.value"
import { KnowledgeCaller, agentRunOf } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import type { KnowledgeNeed } from "@inventory/knowledge-contract/values/KnowledgeNeed.value"
import { ListMyProposalsInput } from "@inventory/knowledge-contract/values/ListMyProposalsInput.value"
import { PasskeyAssertion } from "@inventory/knowledge-contract/values/PasskeyAssertion.value"
import { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import type { Probe } from "@inventory/knowledge-contract/values/Probe.value"
import type { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import { authorshipOf } from "@inventory/knowledge-domain/WorkItem/Authorship.rules"
import { expectedRulingDigest } from "@inventory/knowledge-domain/WorkItem/Digest.rules"
import { EvidenceReader } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.port"
import type { KnowledgeCommandsShape } from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import { KnowledgeCommands } from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import { ProbeReader } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"
import { EvidenceNotFound, NotPermitted } from "@inventory/knowledge-domain/WorkItem/WorkItem.rejection"
import * as Accept from "@inventory/knowledge-domain/WorkItem/commands/AcceptProposal.command"
import * as Reject from "@inventory/knowledge-domain/WorkItem/commands/RejectProposal.command"
import * as Submit from "@inventory/knowledge-domain/WorkItem/commands/SubmitProposal.command"
import * as Withdraw from "@inventory/knowledge-domain/WorkItem/commands/WithdrawPublication.command"
import { MyProposalPage } from "@inventory/knowledge-domain/WorkItem/values/MyProposalPage.value"
import { Proposer } from "@inventory/knowledge-domain/WorkItem/values/Proposer.value"
import { Ruler } from "@inventory/knowledge-domain/WorkItem/values/Ruler.value"
import { SessionLabel } from "@inventory/knowledge-domain/WorkItem/values/SessionLabel.value"
import { Signed } from "@inventory/knowledge-domain/WorkItem/values/Signed.value"

/**
 * The paths the knowledge routes answer on, each a `POST` with a JSON body.
 *
 * **When to use**
 *
 * To call a knowledge route from a test or a client without spelling its path.
 *
 * **Details**
 *
 * `propose` sends a claim, `accept`, `reject` and `withdraw` rule on one, `workItem` reads what is published about one
 * step, `myProposals` reads a page of the caller's own claims with their outcomes, and `pendingProposal` reads one
 * proposal waiting for a ruling with the digests the signing page signs.
 *
 * **Example** (Path of the Propose route)
 *
 * ```ts
 * import { knowledgePaths } from "@inventory/knowledge-host/KnowledgeRoutes"
 *
 * knowledgePaths.propose // => "/knowledge/propose"
 * ```
 *
 * @category constants
 */
export const knowledgePaths = {
  propose: "/knowledge/propose",
  accept: "/knowledge/accept",
  reject: "/knowledge/reject",
  withdraw: "/knowledge/withdraw",
  workItem: "/knowledge/work-item",
  myProposals: "/knowledge/my-proposals",
  pendingProposal: "/knowledge/proposal"
} as const

interface Refusal {
  readonly _tag: string
}

/** A refusal the routes know: how to recognise it, the name its JSON body gives it and its status. */
interface NamedRefusal {
  readonly is: (refusal: Refusal) => boolean
  readonly name: string
  readonly status: number
}

const namedRejection = (named: {
  readonly rejection: S.Constraint & { readonly tag: string }
  readonly status: number
}): NamedRefusal => ({ is: S.is(named.rejection), name: named.rejection.tag, status: named.status })

const ruledOut = (rejection: S.Constraint & { readonly tag: string }): NamedRefusal =>
  namedRejection({ rejection, status: 409 })

/** Every refusal a route fails with besides `KnowledgeRefused`, the first match deciding its status. */
const namedRefusals: ReadonlyArray<NamedRefusal> = [
  { is: StorageUnavailable.is, name: "StorageUnavailable", status: 503 },
  namedRejection({ rejection: NotPermitted, status: 403 }),
  namedRejection({ rejection: EvidenceNotFound, status: 404 }),
  ...A.map(Submit.Command.rejects, ruledOut),
  ...A.map(Accept.Command.rejects, ruledOut),
  ...A.map(Reject.Command.rejects, ruledOut),
  ...A.map(Withdraw.Command.rejects, ruledOut)
]

const answerOf = (named: NamedRefusal): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.jsonUnsafe({ refused: named.name }, { status: named.status })

const refusalResponse = (refusal: Refusal): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
  KnowledgeRefused.is(refusal)
    ? Effect.succeed(
        HttpServerResponse.jsonUnsafe(
          { refused: "KnowledgeRefused", reason: refusal.reason },
          { status: refusalStatus(refusal.reason) }
        )
      )
    : A.findFirst(namedRefusals, (named) => named.is(refusal)).pipe(
        O.match({
          onNone: () =>
            Effect.die(Invariant.make({ message: "A knowledge route failed with a refusal it does not name" })),
          onSome: (named) => Effect.succeed(answerOf(named))
        })
      )

const unreadableBody = () => KnowledgeRefused.make({ reason: "UnreadableBody" })

const bodyOf = <A, RD>(schema: S.ConstraintDecoder<A, RD>) =>
  HttpServerRequest.schemaBodyJson(schema).pipe(Effect.mapError(unreadableBody))

const identified = Effect.fn("Knowledge.identified")(function* (
  need: KnowledgeNeed
): Effect.fn.Return<
  KnowledgeCaller,
  KnowledgeRefused | StorageUnavailable,
  KnowledgeCredentials | HttpServerRequest.HttpServerRequest
> {
  const credentials = yield* KnowledgeCredentials
  const request = yield* HttpServerRequest.HttpServerRequest
  return yield* credentials.identify({ headers: request.headers, need })
})

const proposerOf = (call: { readonly caller: KnowledgeCaller; readonly payload: ProposePayload }): Proposer =>
  KnowledgeCaller.match(call.caller, {
    Person: (person) => Proposer.cases.Person.make({ memberId: person.memberId }),
    Agent: (agent) =>
      Proposer.cases.Agent.make({
        memberId: agent.memberId,
        agent: agent.run.agent,
        session: O.map(call.payload.session, (reported) =>
          SessionLabel.make({ harness: reported.harness, session: reported.session })
        ),
        model: call.payload.model
      })
  })

const sessionOf = (proposer: Proposer): O.Option<SessionLabel> =>
  Proposer.match(proposer, {
    Person: () => O.none(),
    Agent: (agent) => O.map(agent.session, (label) => SessionLabel.make(label)),
    Recheck: () => O.none()
  })

const observed = Effect.fn("Knowledge.observed")(function* (
  probe: Probe
): Effect.fn.Return<ProbeResult, KnowledgeRefused, ProbeReader> {
  const reader = yield* ProbeReader
  const result = yield* reader.observe(probe)
  if (O.isNone(result)) return yield* KnowledgeRefused.make({ reason: "ProbeUnread" })
  return result.value
})

const propose = Effect.fn("Knowledge.propose")(function* (): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  Refusal,
  KnowledgeCredentials | KnowledgeCommands | EvidenceReader | ProbeReader | HttpServerRequest.HttpServerRequest
> {
  const caller = yield* identified("Propose")
  const payload = yield* bodyOf(ProposePayload)
  const evidence = yield* EvidenceReader
  const commands = yield* KnowledgeCommands
  const proposer = proposerOf({ caller, payload })
  const session = sessionOf(proposer)
  const support = yield* Effect.forEach(
    payload.support,
    Effect.fn("Knowledge.cited")(function* (
      source: Pick<ProposedSource, "pointer">
    ): Effect.fn.Return<EvidenceRef, EvidenceNotFound | StorageUnavailable> {
      const read = yield* evidence.open({ organizationId: caller.organizationId, pointer: source.pointer })
      if (O.isNone(read)) return yield* EvidenceNotFound.make({})
      return EvidenceRef.make({
        pointer: source.pointer,
        digest: O.some(read.value.digest),
        authorship: authorshipOf({ author: read.value.author, session })
      })
    }),
    { concurrency: 1 }
  )
  const probes = yield* Effect.forEach(payload.probes, observed, { concurrency: 1 })
  const command = Submit.Command.make({
    organizationId: caller.organizationId,
    item: payload.item,
    proposalId: payload.proposalId,
    state: payload.state,
    reason: payload.reason,
    validFrom: payload.validFrom,
    correction: payload.correction,
    support,
    probes,
    proposer,
    head: payload.head,
    note: payload.note
  })
  const submitted = yield* commands.submit({
    caller,
    commandId: `propose:${payload.item}:${payload.proposalId}`,
    command
  })
  return HttpServerResponse.jsonUnsafe({ proposalId: submitted.proposalId, digest: submitted.digest }, { status: 201 })
})

const rulerFor = Effect.fn("Knowledge.rulerFor")(function* (ruling: {
  readonly caller: KnowledgeCaller
  readonly assertion: PasskeyAssertion
  readonly digest: O.Option<Digest>
}): Effect.fn.Return<
  Ruler,
  KnowledgeRefused | StorageUnavailable,
  KnowledgeCredentials | HttpServerRequest.HttpServerRequest
> {
  if (O.isNone(ruling.digest))
    return yield* Effect.die(Invariant.make({ message: "A ruling's digest could not be computed from decoded values" }))
  const digest = ruling.digest.value
  const credentials = yield* KnowledgeCredentials
  const request = yield* HttpServerRequest.HttpServerRequest
  const keyId = yield* credentials.signedBy({ headers: request.headers, assertion: ruling.assertion, digest })
  return Ruler.make({
    memberId: ruling.caller.memberId,
    role: ruling.caller.role,
    agent: agentRunOf(ruling.caller),
    signed: O.some(Signed.make({ keyId, digest }))
  })
})

const accept = Effect.fn("Knowledge.accept")(function* (): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  Refusal,
  KnowledgeCredentials | KnowledgeCommands | ProbeReader | HttpServerRequest.HttpServerRequest
> {
  const caller = yield* identified("Rule")
  const payload = yield* bodyOf(AcceptPayload)
  const commands = yield* KnowledgeCommands
  const digest = expectedRulingDigest({
    organizationId: caller.organizationId,
    head: payload.head,
    commandId: payload.commandId,
    ruling: "Accept",
    proposalId: payload.proposalId,
    proposalDigest: payload.digest
  })
  const ruler = yield* rulerFor({ caller, assertion: PasskeyAssertion.make(payload.assertion), digest })
  const probes = yield* Effect.forEach(payload.probes, observed, { concurrency: 1 })
  const command = Accept.Command.make({
    organizationId: caller.organizationId,
    item: payload.item,
    head: payload.head,
    ruler,
    openedAt: payload.openedAt,
    proposalId: payload.proposalId,
    digest: payload.digest,
    probes
  })
  const ruled = yield* commands.accept({ caller, commandId: payload.commandId, command })
  return HttpServerResponse.jsonUnsafe({ head: ruled.head })
})

const reject = Effect.fn("Knowledge.reject")(function* (): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  Refusal,
  KnowledgeCredentials | KnowledgeCommands | HttpServerRequest.HttpServerRequest
> {
  const caller = yield* identified("Rule")
  const payload = yield* bodyOf(RejectPayload)
  const commands = yield* KnowledgeCommands
  const digest = expectedRulingDigest({
    organizationId: caller.organizationId,
    head: payload.head,
    commandId: payload.commandId,
    ruling: "Reject",
    proposalId: payload.proposalId,
    proposalDigest: payload.digest
  })
  const ruler = yield* rulerFor({ caller, assertion: PasskeyAssertion.make(payload.assertion), digest })
  const command = Reject.Command.make({
    organizationId: caller.organizationId,
    item: payload.item,
    head: payload.head,
    ruler,
    openedAt: payload.openedAt,
    proposalId: payload.proposalId,
    digest: payload.digest,
    returnReason: payload.returnReason
  })
  const ruled = yield* commands.reject({ caller, commandId: payload.commandId, command })
  return HttpServerResponse.jsonUnsafe({ head: ruled.head })
})

const withdraw = Effect.fn("Knowledge.withdraw")(function* (): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  Refusal,
  KnowledgeCredentials | KnowledgeCommands | HttpServerRequest.HttpServerRequest
> {
  const caller = yield* identified("Rule")
  const payload = yield* bodyOf(WithdrawPayload)
  const commands = yield* KnowledgeCommands
  const digest = expectedRulingDigest({
    organizationId: caller.organizationId,
    head: payload.head,
    commandId: payload.commandId,
    ruling: "Withdraw",
    item: payload.item
  })
  const ruler = yield* rulerFor({ caller, assertion: PasskeyAssertion.make(payload.assertion), digest })
  const command = Withdraw.Command.make({
    organizationId: caller.organizationId,
    item: payload.item,
    head: payload.head,
    ruler,
    openedAt: payload.openedAt
  })
  const ruled = yield* commands.withdraw({ caller, commandId: payload.commandId, command })
  return HttpServerResponse.jsonUnsafe({ head: ruled.head })
})

/**
 * A read the model makes for the caller the request's credential names: the body decoded by `input`, sent to the model
 * by `ask`, and its answer written by `answer`. Both reads take `knowledge:read` or a session; the model refuses
 * whoever may not read what is asked.
 */
const readRoute = <I, A>(read: {
  readonly span: string
  readonly what: string
  readonly input: S.ConstraintDecoder<I>
  readonly answer: S.Codec<A, unknown>
  readonly ask: (call: {
    readonly commands: KnowledgeCommandsShape
    readonly caller: KnowledgeCaller
    readonly input: I
  }) => Effect.Effect<A, Refusal>
}) =>
  Effect.fn(read.span)(function* (): Effect.fn.Return<
    HttpServerResponse.HttpServerResponse,
    Refusal,
    KnowledgeCredentials | KnowledgeCommands | HttpServerRequest.HttpServerRequest
  > {
    const caller = yield* identified("Read")
    const input = yield* bodyOf(read.input)
    const commands = yield* KnowledgeCommands
    const answer = yield* read.ask({ commands, caller, input })
    const encoded = yield* S.encodeEffect(read.answer)(answer).pipe(
      Effect.catch(() => Effect.die(Invariant.make({ message: `A ${read.what} answer could not be encoded` })))
    )
    return HttpServerResponse.jsonUnsafe(encoded)
  })

const workItem = readRoute({
  span: "Knowledge.workItem",
  what: "work-item",
  input: GetWorkItemInput,
  answer: WorkItemAnswer,
  ask: ({ commands, caller, input }) => commands.workItem({ caller, input })
})

const pendingProposal = readRoute({
  span: "Knowledge.pendingProposal",
  what: "pending-proposal",
  input: GetPendingProposalInput,
  answer: PendingProposalAnswer,
  ask: ({ commands, caller, input }) => commands.pendingProposal({ caller, input })
})

const myProposals = Effect.fn("Knowledge.myProposals")(function* (): Effect.fn.Return<
  HttpServerResponse.HttpServerResponse,
  Refusal,
  KnowledgeCredentials | KnowledgeCommands | HttpServerRequest.HttpServerRequest
> {
  const caller = yield* identified("Read")
  const input = yield* bodyOf(ListMyProposalsInput)
  const commands = yield* KnowledgeCommands
  const page = yield* commands.myProposals({ caller, input })
  const encoded = yield* S.encodeEffect(MyProposalPage)(page).pipe(
    Effect.catch(() => Effect.die(Invariant.make({ message: "A page of the caller's proposals could not be encoded" })))
  )
  return HttpServerResponse.jsonUnsafe(encoded)
})

/**
 * The knowledge routes, mounted on a router: `POST` on each of `knowledgePaths`.
 *
 * **When to use**
 *
 * Where the site Worker serves knowledge to people and to agents, beside the MCP route, with a
 * `KnowledgeCredentials`, a `KnowledgeCommands`, an `EvidenceReader` and a `ProbeReader` in the layer.
 *
 * **Details**
 *
 * Every route names its caller before it reads the body: Propose needs the `knowledge:propose` scope or a session,
 * the work-item read, the caller's own proposals and the pending-proposal read `knowledge:read` or a session, and a ruling a session with no agent and a passkey assertion
 * over the ruling digest. A refusal is answered with its status and a JSON body naming it, for example
 * `{ "refused": "KnowledgeRefused", "reason": "ScopeMissing" }` with 403, or `{ "refused": "EvidenceNotFound" }`
 * with 404 when a cited pointer could not be read.
 *
 * **Gotchas**
 *
 * The Propose route opens every cited pointer before it sends anything: one unreadable pointer refuses the whole
 * claim, and nothing reaches the model.
 *
 * @category layers
 */
export const KnowledgeRoutes = HttpRouter.use(
  Effect.fn("Knowledge.mount")(function* (
    router: HttpRouter.HttpRouter
  ): Effect.fn.Return<void, never, KnowledgeCredentials | KnowledgeCommands | EvidenceReader | ProbeReader> {
    const context = yield* Effect.context<KnowledgeCredentials | KnowledgeCommands | EvidenceReader | ProbeReader>()
    const answered = (
      route: Effect.Effect<
        HttpServerResponse.HttpServerResponse,
        Refusal,
        KnowledgeCredentials | KnowledgeCommands | EvidenceReader | ProbeReader | HttpServerRequest.HttpServerRequest
      >
    ) => route.pipe(Effect.catch(refusalResponse), Effect.provideContext(context))
    yield* router.add(
      "POST",
      knowledgePaths.propose,
      Effect.suspend(() => answered(propose()))
    )
    yield* router.add(
      "POST",
      knowledgePaths.accept,
      Effect.suspend(() => answered(accept()))
    )
    yield* router.add(
      "POST",
      knowledgePaths.reject,
      Effect.suspend(() => answered(reject()))
    )
    yield* router.add(
      "POST",
      knowledgePaths.withdraw,
      Effect.suspend(() => answered(withdraw()))
    )
    yield* router.add(
      "POST",
      knowledgePaths.workItem,
      Effect.suspend(() => answered(workItem()))
    )
    yield* router.add(
      "POST",
      knowledgePaths.myProposals,
      Effect.suspend(() => answered(myProposals()))
    )
    yield* router.add(
      "POST",
      knowledgePaths.pendingProposal,
      Effect.suspend(() => answered(pendingProposal()))
    )
  })
)

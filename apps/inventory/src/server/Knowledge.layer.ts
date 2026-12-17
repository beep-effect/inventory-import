/**
 * The knowledge model as the site's knowledge routes reach it: each command and the work-item read sent to the model's
 * server Api as the caller the route checked, the pending proposal a person signs read on its member Api, and every
 * pointer and probe a route opens read through the server Api, since the model's Worker is the one that reads GitHub.
 * Only the site's own call states an agent caller.
 *
 * **Details**
 *
 * decision: 2026-12-17-the-signing-page-is-a-site-page-with-one-read-route
 * decision: 2026-12-17-knowledge-routes-mount-on-the-site-worker
 * decision: 2026-12-17-the-site-states-an-agent-caller-to-the-model-worker
 * decision: 2026-12-17-the-model-worker-reads-github-for-evidence-and-plans
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Headers from "effect/http/Headers"

import type { ClientOf } from "@alchemy.run/domain/Api"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { KnowledgeCredentialsLive } from "@inventory/access-host/KnowledgeCredentials"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { KnowledgeCaller } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import type { PendingProposalAnswer } from "@inventory/knowledge-contract/values/PendingProposalAnswer.value"
import { ProbeResult } from "@inventory/knowledge-contract/values/ProbeResult.value"
import type { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { StatedCaller, statedCallerHeader } from "@inventory/knowledge-contract/values/StatedCaller.value"
import type { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import type { KnowledgeServer } from "@inventory/knowledge-domain/KnowledgeServer.api"
import type { EvidenceReaderShape, Excerpt } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.port"
import { EvidenceReader } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.port"
import type {
  AcceptRefusal,
  KnowledgeCommandsShape,
  RejectRefusal,
  Ruled,
  SubmitRefusal,
  Submitted,
  WithdrawRefusal
} from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import { KnowledgeCommands } from "@inventory/knowledge-domain/WorkItem/KnowledgeCommands.port"
import type { ProbeReaderShape } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"
import { ProbeReader } from "@inventory/knowledge-domain/WorkItem/ProbeReader.port"
import { EvidenceNotFound, NotPermitted } from "@inventory/knowledge-domain/WorkItem/WorkItem.rejection"
import * as Accept from "@inventory/knowledge-domain/WorkItem/commands/AcceptProposal.command"
import * as Reject from "@inventory/knowledge-domain/WorkItem/commands/RejectProposal.command"
import * as Submit from "@inventory/knowledge-domain/WorkItem/commands/SubmitProposal.command"
import * as Withdraw from "@inventory/knowledge-domain/WorkItem/commands/WithdrawPublication.command"
import { MyProposalPage } from "@inventory/knowledge-domain/WorkItem/values/MyProposalPage.value"

import type { ModelsShape } from "./Models.service.ts"
import { Models, carriedNow, workerFailed } from "./Models.service.ts"

/** The refusals `SubmitProposal` declares, read by their tag; anything else is the records not reached. */
const SubmitRefused = S.Union([...Submit.Command.rejects]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** The refusals `AcceptProposal` declares, read by their tag; anything else is the records not reached. */
const AcceptRefused = S.Union([...Accept.Command.rejects]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** The refusals `RejectProposal` declares, read by their tag; anything else is the records not reached. */
const RejectRefused = S.Union([...Reject.Command.rejects]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** The refusals `WithdrawPublication` declares, read by their tag; anything else is the records not reached. */
const WithdrawRefused = S.Union([...Withdraw.Command.rejects]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

type KnowledgeServerClient = ClientOf<typeof KnowledgeServer>

/**
 * The headers a call sent as `caller` carries: a person's session cookie and page member header as the request being
 * answered carries them, or, for an agent, the agent stated in its header and nothing else.
 */
const headersFor = (caller: KnowledgeCaller): Effect.Effect<Headers.Headers> =>
  KnowledgeCaller.match(caller, {
    Person: () => carriedNow,
    Agent: (agent) =>
      S.encodeEffect(StatedCaller)(agent).pipe(
        Effect.map((stated) => Headers.fromInput(R.singleton(statedCallerHeader, stated))),
        Effect.catch(() =>
          Effect.die(Invariant.make({ message: "A checked agent caller could not be written in its header" }))
        )
      )
  })

/** A call to the knowledge model's server Api, sent as `caller`: what `send` answers, its failures as they came. */
const sentAs = Effect.fnUntraced(function* <A, E>(call: {
  readonly models: ModelsShape
  readonly caller: KnowledgeCaller
  readonly send: (sent: {
    readonly server: KnowledgeServerClient
    readonly headers: Headers.Headers
  }) => Effect.Effect<A, E, Scope.Scope>
}): Effect.fn.Return<A, E, Scope.Scope> {
  const headers = yield* headersFor(call.caller)
  const server = yield* call.models.knowledgeServer
  return yield* call.send({ server, headers })
})

/** What a ruling answers: the publication head its receipt replies with. */
const ruledBy = (receipt: { readonly reply: { readonly head: Revision } }): Ruled => ({ head: receipt.reply.head })

/**
 * Sends the knowledge routes' commands and their two reads (a work item, the caller's own proposals) to the knowledge
 * model's server Api, each as the caller the route checked: a person as the request's own session, which the model judges again, and an agent stated
 * in `statedCallerHeader`, which the model's session reads on the server Api alone. A refusal the command or the read
 * declares comes back typed; anything else (a model that cannot be reached, a session the model refuses) is
 * `StorageUnavailable`, as a records store that cannot be reached is.
 *
 * **Details**
 *
 * The two reads go to the server Api, not the member Api a page reaches: the member Api never reads a stated caller, so
 * an agent's `knowledge:read` token reaches the model only this way.
 * The pending-proposal read goes to the member Api as the person's own session; an agent is refused it before it
 * is sent, as the model refuses anyone who may not rule.
 *
 * @category layers
 */
export const KnowledgeCommandsOverModel = Layer.effect(
  KnowledgeCommands,
  Effect.gen(function* () {
    const models = yield* Models
    const submit: KnowledgeCommandsShape["submit"] = Effect.fn("KnowledgeCommands.submit")(function* ({
      caller,
      commandId,
      command
    }): Effect.fn.Return<Submitted, SubmitRefusal | StorageUnavailable, Scope.Scope> {
      const receipt = yield* sentAs({
        models,
        caller,
        send: ({ server, headers }) => server.SubmitProposal(command, { headers, commandId })
      }).pipe(
        Effect.catchIf(
          SubmitRefused.is,
          Effect.fail,
          workerFailed({ step: "KnowledgeCommands.submit", during: "Write" })
        )
      )
      return { proposalId: receipt.reply.proposalId, digest: receipt.reply.digest }
    }, Effect.scoped)
    const accept: KnowledgeCommandsShape["accept"] = Effect.fn("KnowledgeCommands.accept")(function* ({
      caller,
      commandId,
      command
    }): Effect.fn.Return<Ruled, AcceptRefusal | StorageUnavailable, Scope.Scope> {
      const receipt = yield* sentAs({
        models,
        caller,
        send: ({ server, headers }) => server.AcceptProposal(command, { headers, commandId })
      }).pipe(
        Effect.catchIf(
          AcceptRefused.is,
          Effect.fail,
          workerFailed({ step: "KnowledgeCommands.accept", during: "Write" })
        )
      )
      return ruledBy(receipt)
    }, Effect.scoped)
    const reject: KnowledgeCommandsShape["reject"] = Effect.fn("KnowledgeCommands.reject")(function* ({
      caller,
      commandId,
      command
    }): Effect.fn.Return<Ruled, RejectRefusal | StorageUnavailable, Scope.Scope> {
      const receipt = yield* sentAs({
        models,
        caller,
        send: ({ server, headers }) => server.RejectProposal(command, { headers, commandId })
      }).pipe(
        Effect.catchIf(
          RejectRefused.is,
          Effect.fail,
          workerFailed({ step: "KnowledgeCommands.reject", during: "Write" })
        )
      )
      return ruledBy(receipt)
    }, Effect.scoped)
    const withdraw: KnowledgeCommandsShape["withdraw"] = Effect.fn("KnowledgeCommands.withdraw")(function* ({
      caller,
      commandId,
      command
    }): Effect.fn.Return<Ruled, WithdrawRefusal | StorageUnavailable, Scope.Scope> {
      const receipt = yield* sentAs({
        models,
        caller,
        send: ({ server, headers }) => server.WithdrawPublication(command, { headers, commandId })
      }).pipe(
        Effect.catchIf(
          WithdrawRefused.is,
          Effect.fail,
          workerFailed({ step: "KnowledgeCommands.withdraw", during: "Write" })
        )
      )
      return ruledBy(receipt)
    }, Effect.scoped)
    const workItem: KnowledgeCommandsShape["workItem"] = Effect.fn("KnowledgeCommands.workItem")(function* ({
      caller,
      input
    }): Effect.fn.Return<WorkItemAnswer, NotPermitted | StorageUnavailable, Scope.Scope> {
      return yield* sentAs({
        models,
        caller,
        send: ({ server, headers }) =>
          server.GetWorkItem({ item: input.item, validAt: input.validAt, knownAt: input.knownAt }, { headers })
      }).pipe(
        Effect.catchIf(
          NotPermitted.is,
          Effect.fail,
          workerFailed({ step: "KnowledgeCommands.workItem", during: "Read" })
        )
      )
    }, Effect.scoped)
    const pendingProposal: KnowledgeCommandsShape["pendingProposal"] = Effect.fn("KnowledgeCommands.pendingProposal")(
      function* ({
        caller,
        input
      }): Effect.fn.Return<PendingProposalAnswer, NotPermitted | StorageUnavailable, Scope.Scope> {
        // A pending proposal is a person's to sign: it is read on the member Api, as the request's own session, and
        // the member Api never reads a stated agent, so an agent is refused here as the model would refuse it.
        if (KnowledgeCaller.guards.Agent(caller)) return yield* NotPermitted.make({})
        const headers = yield* carriedNow
        const member = yield* models.knowledgeMember
        return yield* member
          .GetPendingProposal({ proposalId: input.proposalId }, { headers })
          .pipe(
            Effect.catchIf(
              NotPermitted.is,
              Effect.fail,
              workerFailed({ step: "KnowledgeCommands.pendingProposal", during: "Read" })
            )
          )
      },
      Effect.scoped
    )
    const myProposals: KnowledgeCommandsShape["myProposals"] = Effect.fn("KnowledgeCommands.myProposals")(function* ({
      caller,
      input
    }): Effect.fn.Return<MyProposalPage, NotPermitted | StorageUnavailable, Scope.Scope> {
      const page = yield* sentAs({
        models,
        caller,
        send: ({ server, headers }) =>
          server.ListMyProposals(
            {},
            { headers, ...O.match(input.after, { onNone: () => ({}), onSome: (after) => ({ after }) }) }
          )
      }).pipe(
        Effect.catchIf(
          NotPermitted.is,
          Effect.fail,
          workerFailed({ step: "KnowledgeCommands.myProposals", during: "Read" })
        )
      )
      return MyProposalPage.make({ entries: page.entries, cursor: O.fromNullOr(page.cursor) })
    }, Effect.scoped)
    return KnowledgeCommands.of({ submit, accept, reject, withdraw, workItem, myProposals, pendingProposal })
  })
)

/**
 * Opens a cited pointer through the knowledge model's server Api (`ReadEvidence`), in the organization the route
 * checked: the model's Worker reads the source. A pointer the source does not hold is none; a source or a model that
 * could not be reached is `StorageUnavailable`, so it is never read as a missing pointer.
 *
 * **Details**
 *
 * decision: 2026-12-17-the-model-worker-reads-github-for-evidence-and-plans
 *
 * @category layers
 */
export const EvidenceReaderOverModel = Layer.effect(
  EvidenceReader,
  Effect.gen(function* () {
    const models = yield* Models
    const open: EvidenceReaderShape["open"] = Effect.fn("EvidenceReader.open")(function* ({
      organizationId,
      pointer
    }): Effect.fn.Return<O.Option<Excerpt>, StorageUnavailable, Scope.Scope> {
      const server = yield* models.knowledgeServer
      return yield* server.ReadEvidence({ organizationId, pointer }).pipe(
        Effect.map((read) => O.some({ excerpt: read.excerpt, digest: read.digest, author: read.author })),
        Effect.catchIf(
          EvidenceNotFound.is,
          () => Effect.succeedNone,
          workerFailed({ step: "EvidenceReader.open", during: "Read" })
        )
      )
    }, Effect.scoped)
    return EvidenceReader.of({ open })
  })
)

/**
 * Observes a probe through the knowledge model's server Api (`ObserveProbe`): the model's Worker reads the source. A
 * probe the model could not observe, or a model that could not be reached, is no observation, which the routes refuse
 * as unread; the failure is logged.
 *
 * **Details**
 *
 * decision: 2026-12-17-the-model-worker-reads-github-for-evidence-and-plans
 *
 * @category layers
 */
export const ProbeReaderOverModel = Layer.effect(
  ProbeReader,
  Effect.gen(function* () {
    const models = yield* Models
    const observe: ProbeReaderShape["observe"] = Effect.fn("ProbeReader.observe")(function* (
      probe
    ): Effect.fn.Return<O.Option<ProbeResult>, never, Scope.Scope> {
      const server = yield* models.knowledgeServer
      return yield* server.ObserveProbe({ probe }).pipe(
        // The query's key annotation reads the result as its plain struct; the port's result is the branded value.
        Effect.map((answer) => O.map(answer.observed, ProbeResult.make)),
        Effect.catch(() =>
          Effect.logWarning("The knowledge model's Worker could not observe a probe").pipe(
            Effect.annotateLogs("app.step", "ProbeReader.observe"),
            Effect.as(O.none())
          )
        )
      )
    }, Effect.scoped)
    return ProbeReader.of({ observe })
  })
)

/**
 * Everything the knowledge routes ask for, over the models: who calls, from the request's own credential
 * (`KnowledgeCredentialsLive`, the access context's), the knowledge model reached as that caller
 * (`KnowledgeCommandsOverModel`), and the pointers and probes a route opens, read by the model's Worker
 * (`EvidenceReaderOverModel`, `ProbeReaderOverModel`).
 *
 * **When to use**
 *
 * Wherever the routes are mounted beside the MCP route: the Worker's services and the in-memory test app both add it,
 * so the two compose the routes alike.
 *
 * **Details**
 *
 * decision: 2026-12-17-knowledge-routes-mount-on-the-site-worker
 *
 * @category layers
 */
export const KnowledgeOverModel = Layer.mergeAll(
  KnowledgeCredentialsLive,
  KnowledgeCommandsOverModel,
  EvidenceReaderOverModel,
  ProbeReaderOverModel
)

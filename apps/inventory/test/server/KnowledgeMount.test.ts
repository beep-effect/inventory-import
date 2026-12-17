/**
 * The knowledge routes mounted on the site's Worker, over the knowledge model hosted as the model's Worker hosts it
 * (on the memory host, behind its own session over a lookup that signs nobody in). What it holds: a Propose an agent
 * sends through the mounted route opens its cited pointer through the model and reaches the model as that agent,
 * over the binding and in process alike; a page's request forwarded to the model never carries a stated caller,
 * whatever it sent; and the model reads a stated caller on its server Api alone, never on a member Api's call. What it
 * does not hold: the credential check itself (the access context's tests) and the GitHub readers (held).
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import * as HttpEffect from "effect/http/HttpEffect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import * as Domain from "@alchemy.run/domain"

import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import type { SessionLookupShape, SessionVerdict } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
import type { KnowledgeCredentialsShape } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { KnowledgeCredentials } from "@inventory/knowledge-contract/KnowledgeCredentials.port"
import { ProposePayload, ProposedSource } from "@inventory/knowledge-contract/Propose.payload"
import { BlockerState } from "@inventory/knowledge-contract/values/BlockerState.value"
import { Digest } from "@inventory/knowledge-contract/values/Digest.value"
import { KnowledgeCaller } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import { Pointer } from "@inventory/knowledge-contract/values/Pointer.value"
import { ProposalId } from "@inventory/knowledge-contract/values/ProposalId.id"
import { Reason } from "@inventory/knowledge-contract/values/Reason.value"
import { Revision } from "@inventory/knowledge-contract/values/Revision.value"
import { StatedCaller, statedCallerHeader } from "@inventory/knowledge-contract/values/StatedCaller.value"
import { WorkItemAnswer } from "@inventory/knowledge-contract/values/WorkItemAnswer.value"
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"
import { EvidenceReaderMemory } from "@inventory/knowledge-domain/WorkItem/EvidenceReader.memory"
import { PlanStepsMemory } from "@inventory/knowledge-domain/WorkItem/PlanSteps.memory"
import { ProbeReaderMemory } from "@inventory/knowledge-domain/WorkItem/ProbeReader.memory"
import { ProposalRowsMemory } from "@inventory/knowledge-domain/WorkItem/ProposalRows.memory"
import { VersionRowsMemory } from "@inventory/knowledge-domain/WorkItem/VersionRows.memory"
import { KnowledgeRoutes, knowledgePaths } from "@inventory/knowledge-host/KnowledgeRoutes"
import { modelsOn, modelsWorker, processReceiptKey } from "@inventory/model-app/Models"

import { modelRoutePrefix } from "../../src/api/Model.contract.ts"
import {
  EvidenceReaderOverModel,
  KnowledgeCommandsOverModel,
  ProbeReaderOverModel
} from "../../src/server/Knowledge.layer.ts"
import type { ModelBinding } from "../../src/server/Models.service.ts"
import { Models } from "../../src/server/Models.service.ts"
import { CatalogTwins, TestFetch, testOrigin } from "./support/app.ts"

const organizationId = OrganizationId.make("org_prairie")
const item = WorkItemRef.make("goals/knowledge-surfaces#4")
const cited = Pointer.cases.PullRequest.make({ number: 7, head: Str.repeat("a", 40) })

/** The agent the site's credential check names: an editor's token, capped at editor. */
const agent = KnowledgeCaller.cases.Agent.make({
  organizationId,
  memberId: MemberId.make("mem_ana"),
  role: Role.Enum.editor,
  run: AgentRun.make({ agent: "Claude", maxRole: Role.Enum.editor })
})

/** The model's session lookup in this test: no cookie signs anybody in, so only a stated agent gets through. */
const nobodySignedIn = Layer.sync(SessionLookup, () => {
  const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(
    function* (): Effect.fn.Return<SessionVerdict, NotSignedIn> {
      return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
    }
  )
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(
    function* (): Effect.fn.Return<O.Option<Member>> {
      return yield* Effect.succeedNone
    }
  )
  const operatorOf: SessionLookupShape["operatorOf"] = noOperator
  return SessionLookup.of({ verdictOf, memberNow, operatorOf })
})

/** The knowledge model's stores in memory, with the one pointer the Propose cites readable in the organization. */
const knowledgeStores = Layer.mergeAll(
  EvidenceReaderMemory([
    {
      organizationId,
      pointer: cited,
      excerpt: "the cited change",
      digest: Digest.make(Str.repeat("1", 64)),
      author: O.none()
    }
  ]),
  PlanStepsMemory([]),
  ProbeReaderMemory([]),
  ProposalRowsMemory,
  VersionRowsMemory
)

/** Every model the model's Worker hosts, on the memory host. */
const hosted = modelsOn({
  platform: Domain.InMemory,
  sessions: nobodySignedIn,
  catalogStores: CatalogTwins,
  accessStores: AccessModelStoresMemory,
  knowledgeStores,
  receipts: processReceiptKey
})

/** A binding whose every request `answer` answers, as a Worker answers its `fetch`. */
const answeredBy = <E>(
  answer: Effect.Effect<HttpServerResponse.HttpServerResponse, E, HttpServerRequest.HttpServerRequest | Scope.Scope>
): ModelBinding => {
  const handler = HttpEffect.toWebHandler(answer)
  return { fetch: (input, init) => handler(new Request(input, init)) }
}

/** The binding answered by the model Worker's own fetch, on `hosted`. */
const modelWorker = Effect.fnUntraced(function* (): Effect.fn.Return<ModelBinding, never, Scope.Scope> {
  const built = yield* Layer.build(hosted)
  const worker = yield* Effect.provideContext(modelsWorker, built)
  return answeredBy(worker.fetch)
})

/** The site's credential check, scripted: every request is the agent's. */
const agentCalls = Layer.sync(KnowledgeCredentials, () => {
  const identify: KnowledgeCredentialsShape["identify"] = () => Effect.succeed(agent)
  const signedBy: KnowledgeCredentialsShape["signedBy"] = () =>
    Effect.die(Invariant.make({ message: "No ruling is signed in this test" }))
  return KnowledgeCredentials.of({ identify, signedBy })
})

/** The routes mounted as the site mounts them, over `models`. */
const mountedOver = <E, R>(models: Layer.Layer<Models, E, R>) =>
  KnowledgeRoutes.pipe(
    Layer.provide(
      Layer.mergeAll(agentCalls, KnowledgeCommandsOverModel, EvidenceReaderOverModel, ProbeReaderOverModel).pipe(
        Layer.provide(models)
      )
    )
  )

/** What the Propose route answers: the proposal it submitted, or the name of a refusal. */
class ProposeAnswer extends S.Opaque<ProposeAnswer, { readonly brand: unique symbol }>()(
  S.Struct({
    proposalId: S.String.pipe(S.OptionFromOptionalKey),
    refused: S.String.pipe(S.OptionFromOptionalKey)
  })
) {
  static readonly decodeEffect = S.decodeEffect(S.fromJsonString(this))
}

/** A claim that a step is blocked, citing the one readable pointer. */
const proposal = S.encodeEffect(S.fromJsonString(ProposePayload))(
  ProposePayload.make({
    item,
    proposalId: ProposalId.make("p-mount"),
    state: BlockerState.Enum.Blocked,
    reason: Reason.cases.WaitsOnBenjamin.make({}),
    validFrom: DateTime.makeUnsafe("2026-01-01T00:00:00.000Z"),
    correction: O.none(),
    support: [ProposedSource.make({ pointer: cited })],
    probes: [],
    head: Revision.make(0),
    note: O.none(),
    session: O.none(),
    model: O.none()
  })
)

/** The agent stated as the site states it. */
const statedAgent = S.encodeEffect(StatedCaller)(agent).pipe(
  Effect.map((stated) => Headers.fromInput(R.singleton(statedCallerHeader, stated)))
)

describe("the knowledge routes on the site's Worker", () => {
  it.effect.each([{ mode: "Binding" }, { mode: "InProcess" }] as const)(
    "a Propose an agent sends through the mounted route reaches the knowledge model as that agent over $mode",
    Effect.fnUntraced(function* ({ mode }): Effect.fn.Return<void, never, Scope.Scope> {
      const models = yield* mode === "Binding"
        ? modelWorker().pipe(Effect.map(Models.overBinding))
        : Effect.succeed(Models.overHosted().pipe(Layer.provide(hosted)))
      const context = yield* Layer.build(TestFetch.layer(mountedOver(models)))
      const site = Context.get(context, TestFetch)
      const body = yield* proposal.pipe(Effect.orDie)
      const response = yield* site.handle(
        new Request(`${testOrigin}${knowledgePaths.propose}`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: "Bearer token" },
          body
        })
      )
      const text = yield* Effect.promise(() => response.text())
      const answer = yield* ProposeAnswer.decodeEffect(text).pipe(Effect.orDie)
      // A 201 is the model's receipt: it took the claim as the agent, whose run its session read from the site.
      expect([response.status, answer.proposalId, answer.refused]).toEqual([201, O.some("p-mount"), O.none()])
    }, Effect.scoped)
  )

  it.effect(
    "a page's request forwarded to the model never carries a stated caller, whatever it sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const seen = MutableRef.make<ReadonlyArray<O.Option<string>>>([])
      const binding = answeredBy(
        Effect.gen(function* () {
          const { headers } = yield* HttpServerRequest.HttpServerRequest
          MutableRef.update(seen, A.append(Headers.get(headers, statedCallerHeader)))
          return HttpServerResponse.empty({ status: 204 })
        })
      )
      const context = yield* Layer.build(Models.overBinding(binding))
      const models = Context.get(context, Models)
      const forged = yield* statedAgent.pipe(Effect.orDie)
      const request = HttpServerRequest.fromWeb(
        new Request(`http://localhost${modelRoutePrefix}/knowledge/member`, { method: "POST", headers: forged })
      )
      yield* models.member({ model: "knowledge", request, addressedMember: O.none() })
      expect(MutableRef.get(seen)).toEqual([O.none()])
    }, Effect.scoped)
  )

  it.effect(
    "the model reads a stated caller on its server Api, and never on a member Api's call",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const binding = yield* modelWorker()
      const context = yield* Layer.build(Models.overBinding(binding))
      const models = Context.get(context, Models)
      const headers = yield* statedAgent.pipe(Effect.orDie)
      const now = yield* DateTime.now
      const asked = { item, validAt: now, knownAt: now }
      const server = yield* models.knowledgeServer
      const member = yield* models.knowledgeMember
      const read = yield* server.GetWorkItem(asked, { headers }).pipe(Effect.orDie)
      // The same header in a member call's own message headers is never read: nobody's session signs it in.
      const refused = yield* member.GetWorkItem(asked, { headers }).pipe(Effect.flip, Effect.orDie)
      expect([WorkItemAnswer.guards.NotKnown(read), NotSignedIn.is(refused)]).toEqual([true, true])
    }, Effect.scoped)
  )
})

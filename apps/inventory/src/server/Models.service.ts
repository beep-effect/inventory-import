/**
 * Connects the site's Worker to the models. Pages use the forwarding route to reach the member API.
 * Only server code can use the server API. Both carry the request's session cookie and page member header
 * so the model can authenticate the caller itself.
 *
 * **Details**
 *
 * The development stack and deployed Workers reach the model Worker over the `MODEL` service binding.
 * Standalone Vite runs `modelsOn` in the site Worker with in-memory storage. It handles the same calls, and its live
 * reads once the Worker gives them sockets (`liveReadsOn`).
 *
 * decision: bun-run-dev-starts-alchemys-stack-and-keeps-its-data
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import type { ApiServer, ClientOf } from "@alchemy.run/domain/Api"
import { CommandIdReused } from "@alchemy.run/domain/Command"
import * as InMemoryPlatform from "@alchemy.run/domain/InMemory"
import type * as Query from "@alchemy.run/domain/Query"
import { ConsistencyTimeout } from "@alchemy.run/domain/View"

import * as Span from "@beep/observability/Span"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import type { Person } from "@inventory/access-contract/People/values/Person.value"
import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AccessMemberApi } from "@inventory/access-domain/AccessMember.api"
import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import { AccessServerApi } from "@inventory/access-domain/AccessServer.api"
import * as OrganizationState from "@inventory/access-domain/Organization/Organization.state"
import type { MemberCommandsShape } from "@inventory/access-domain/People/MemberCommands.port"
import { MemberCommands } from "@inventory/access-domain/People/MemberCommands.port"
import * as AddMember from "@inventory/access-domain/People/commands/AddMember.command"
import * as ChangeRole from "@inventory/access-domain/People/commands/ChangeRole.command"
import * as FoundOrganization from "@inventory/access-domain/People/commands/FoundOrganization.command"
import * as RemoveMember from "@inventory/access-domain/People/commands/RemoveMember.command"
import { foundingIssuerHeader } from "@inventory/access-host/SessionLookup"
import {
  ItemChanged as ContractItemChanged,
  ItemNotFound as ContractItemNotFound
} from "@inventory/catalog-contract/Catalog.contract"
import { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import type { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { prepareConfirm, pressPicture } from "@inventory/catalog-domain/Confirm/ConfirmPress.rules"
import { ConfirmStillSaving } from "@inventory/catalog-domain/Confirm/ConfirmStillSaving.rejection"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import type { ImportBatchStore } from "@inventory/catalog-domain/Draft/ImportBatchStore.port"
import type { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import {
  ImportNotFound,
  NoImportThere,
  NotOpen,
  NotPermitted,
  ReviewMovedOn,
  StillBeingTakenBack
} from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import type {
  ConfirmRefused,
  ImportCommandsShape,
  RemoveRefused,
  ReopenRefused,
  TakeBackRefused
} from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import type { ImportListStore } from "@inventory/catalog-domain/Import/ImportListStore.port"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { StageUploadShape } from "@inventory/catalog-domain/Import/StageUpload.port"
import { StageUpload } from "@inventory/catalog-domain/Import/StageUpload.port"
import type { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import type { TeamChannel } from "@inventory/catalog-domain/Import/TeamChannel.external"
import type { TeamChannelSetting } from "@inventory/catalog-domain/Import/TeamChannelSetting.port"
import {
  ConfirmPlanExpired,
  NotWhatWasShown,
  PlanBehind
} from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import { HasItemsInForce } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import { NotClosed } from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import {
  ItemsStillBeingWritten,
  MoreKeptThanInForce,
  NotImported
} from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { LineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
import { TakeBackHeld } from "@inventory/catalog-domain/Import/values/TakeBackHeld.value"
import { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import { ItemNotFound } from "@inventory/catalog-domain/Item/Item.rejection"
import type { ItemCommandsShape } from "@inventory/catalog-domain/Item/ItemCommands.port"
import { ItemCommands } from "@inventory/catalog-domain/Item/ItemCommands.port"
import { ItemOrigins } from "@inventory/catalog-domain/Item/ItemOrigins.port"
import { itemIdOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
import type { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { sameAsEdit } from "@inventory/catalog-domain/Item/StoredItemEdit.rules"
import { takeBackSeeded as removeSeeded } from "@inventory/catalog-domain/Item/TakeBackSeeded.handler"
import * as EditItem from "@inventory/catalog-domain/Item/commands/EditItem.command"
import * as RemoveItem from "@inventory/catalog-domain/Item/commands/RemoveItem.command"
import { EditTaken } from "@inventory/catalog-domain/Item/values/EditTaken.value"
import type { ItemInstance } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { itemInstanceOf } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import type { SeededTakeBack } from "@inventory/catalog-domain/Item/values/SeededTakeBack.value"
import { SeededRemoval, nothingTakenBack } from "@inventory/catalog-domain/Item/values/SeededTakeBack.value"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import type { Decider } from "@inventory/catalog-domain/Suggestion/Decider.external"
import type { DeciderStatus } from "@inventory/catalog-domain/Suggestion/DeciderStatus.external"
import type { Suggester } from "@inventory/catalog-domain/Suggestion/Suggester.external"
import type { SuggesterStatus } from "@inventory/catalog-domain/Suggestion/SuggesterStatus.external"
import type { SuggestionStore } from "@inventory/catalog-domain/Suggestion/SuggestionStore.port"
import { NotUploading } from "@inventory/catalog-domain/Upload/Upload.rejection"
import type { UploadCommandsShape } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import { UploadCommands } from "@inventory/catalog-domain/Upload/UploadCommands.port"
import { AlreadyBegun } from "@inventory/catalog-domain/Upload/commands/BeginUpload.command"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import { MemberId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import type { StorageStep } from "@inventory/kernel/Storage"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { statedCallerHeader } from "@inventory/knowledge-contract/values/StatedCaller.value"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { KnowledgeMember } from "@inventory/knowledge-domain/KnowledgeMember.api"
import { KnowledgeServer } from "@inventory/knowledge-domain/KnowledgeServer.api"
import { CatalogStoresD1 } from "@inventory/model-app/CatalogHost"
import { HostedModel, addressedMemberHeader } from "@inventory/model-app/HostedModel"
import {
  HostedModels,
  accessAdminPath,
  accessMemberPath,
  accessServerPath,
  modelsOn,
  processReceiptKey,
  serveMemberRequest
} from "@inventory/model-app/Models"
import type { ModelAllowanceGatewayShape } from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import {
  ModelAllowanceGateway,
  uncountedSentence,
  usedUpSentence
} from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import {
  AllowanceAnswer,
  taken,
  uncounted,
  usedUp
} from "@inventory/usage-contract/Allowance/values/AllowanceAnswer.value"
import type { ModelCallPurpose } from "@inventory/usage-contract/Allowance/values/ModelCallPurpose.value"
import { modelCallPurposeNotation } from "@inventory/usage-contract/Allowance/values/ModelCallPurpose.value"
import type { Session } from "@inventory/usage-domain/Actor/Session.middleware"
import { SessionSaidPerCall } from "@inventory/usage-domain/Actor/Session.middleware"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

import { modelLiveMemberParam } from "../api/Model.contract.ts"
import { $I } from "../internal/identity.ts"

/**
 * The client of the usage model's server Api (`TakeCall`), which only the site's own code holds.
 *
 * @category models
 */
export type UsageServerClient = ClientOf<typeof UsageServerApi>

/** The address the binding is reached at: a Worker's binding takes any host, and the path chooses the Api. */
const bound = "http://model"

/**
 * The headers of the request being answered that a call to a model carries: the session cookie, which names the
 * member, and the page's member header, which can only refuse (`SessionLookup`). Nothing else of the browser's request
 * reaches the model's Worker on the site's own calls.
 *
 * @category constants
 */
export const carried = A.make("cookie", pageMemberHeader)

/** `headers` with only what a model call carries. */
const carriedOf = (headers: Headers.Headers): Headers.Headers =>
  Headers.fromInput(R.getSomes(R.fromIterableWith(carried, (name) => [name, Headers.get(headers, name)])))

/**
 * The service binding as the site's Worker holds it: a request in, a response out, as the platform's `fetch`.
 * Cloudflare's `Fetcher` is one; it is named by shape here, so code that is not the Worker's (the tests) compiles
 * without the Workers' types.
 *
 * @category models
 */
export interface ModelBinding {
  readonly siteIssuer?: string
  readonly fetch: typeof globalThis.fetch
}

/**
 * A request for a hosted model's member Api: which model its address named, the request as it came, and the addressed
 * member of a live read.
 *
 * @category models
 */
export interface MemberCall {
  readonly model: HostedModel
  readonly request: HttpServerRequest.HttpServerRequest
  readonly addressedMember: O.Option<MemberId>
}

/** The model needs the read, with the gateway's assertion supplied only in its internal header. */
const memberForwardPath = ({ model, request }: Pick<MemberCall, "model" | "request">): string => {
  const path = HostedModel.memberPath(model)
  return O.match(HttpServerRequest.toURL(request), {
    onNone: () => path,
    onSome: (url) => {
      url.searchParams.delete(modelLiveMemberParam)
      return `${path}${url.search}`
    }
  })
}

/**
 * The model's Worker did not answer over the binding: a fault of the platform, said as a 502.
 *
 * @category errors
 */
export class ModelsUnreachable extends S.TaggedError<ModelsUnreachable, { readonly brand: unique symbol }>(
  $I.id("ModelsUnreachable")
)(
  "ModelsUnreachable",
  // Server-side only: logged, never in a response, so its stack is kept.
  { cause: S.Defect({ includeStack: true }) },
  { description: "The model's Worker did not answer over the binding: a fault of the platform, said as a 502." }
) {}

export declare namespace ModelsUnreachable {
  /**
   * The encoded form of `ModelsUnreachable`.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ModelsUnreachable"
    readonly cause: S.Json
  }
}

/**
 * The members provided by `Models`.
 *
 * @category services
 */
export interface ModelsShape {
  /** The usage model's server Api, for one call: built in the caller's scope and gone with it. */
  readonly usageServer: Effect.Effect<UsageServerClient, never, Scope.Scope>
  /** The catalog's server command client and member query client, scoped to a request. */
  readonly catalogServer: Effect.Effect<ClientOf<typeof CatalogServerApi>, never, Scope.Scope>
  readonly catalogMember: Effect.Effect<ClientOf<typeof CatalogMemberApi>, never, Scope.Scope>
  /**
   * A page's call (a POST) or live read (a WebSocket upgrade) to the member Api of the model it names, as it came,
   * with the member id the route read from the upgrade address: answered by the Api itself, its refusals typed in
   * the answer. A 101 comes back with its socket, and the copy the API's security headers are set on keeps it (seen
   * under `alchemy dev` by the harness test beside the stack test).
   */
  readonly member: (call: MemberCall) => Effect.Effect<HttpServerResponse.HttpServerResponse>
  /** The access model's server Api (whether an organization was founded, the add), scoped to a request. */
  readonly accessServer: Effect.Effect<ClientOf<typeof AccessServerApi>, never, Scope.Scope>
  /** The access model's member Api (the change of a role, the removal, the people), scoped to a request. */
  readonly accessMember: Effect.Effect<ClientOf<typeof AccessMemberApi>, never, Scope.Scope>
  /**
   * The knowledge model's server Api (its four commands, and the reads the site makes for a caller it checked: a
   * work item, a pointer about to be cited, a probe), scoped to a request.
   */
  readonly knowledgeServer: Effect.Effect<ClientOf<typeof KnowledgeServer>, never, Scope.Scope>
  /** The knowledge model's member Api (a member's reads of the knowledge model), scoped to a request. */
  readonly knowledgeMember: Effect.Effect<ClientOf<typeof KnowledgeMember>, never, Scope.Scope>
  /**
   * A named operator's founding of a new organization, sent to the access model's admin Api as the operator's own
   * session (the headers a model call carries), which the Api judges again (`AdminSession`). The route supplies
   * the idempotent command id. A refusal the command declares comes back typed;
   * anything else (the model not reached, a session it refuses) is the records not reached.
   */
  readonly found: (founding: {
    readonly commandId: string
    readonly command: FoundOrganization.Command
    readonly headers: Headers.Headers
  }) => Effect.Effect<void, FoundOrganization.Refusal | StorageUnavailable>
}

/** The web request a page sent, as `toWeb` hands it back: in a Worker it came as one, so this cannot fail. */
const webRequestOf = (request: HttpServerRequest.HttpServerRequest): Effect.Effect<Request> =>
  HttpServerRequest.toWeb(request).pipe(
    Effect.catch(() =>
      Effect.die(Invariant.make({ message: "The request a page sent the model's Worker was not a web request" }))
    )
  )

/** `forwarded` sent on the binding and its answer handed back as it came: a Worker that does not answer is a 502. */
const answeredOver =
  (binding: ModelBinding) =>
  (forwarded: Request): Effect.Effect<HttpServerResponse.HttpServerResponse> =>
    Effect.tryPromise({
      try: () => binding.fetch(forwarded),
      catch: (cause) => ModelsUnreachable.make({ cause })
    }).pipe(
      Effect.map((response) => HttpServerResponse.raw(response, { status: response.status })),
      // Said as the gateway's 502, with no word about the model.
      Effect.catchTag("ModelsUnreachable", () =>
        Effect.as(
          Effect.logError("The model's Worker did not answer over the binding").pipe(
            Effect.annotateLogs("error.type", "ModelsUnreachable")
          ),
          HttpServerResponse.empty({ status: 502 })
        )
      )
    )

/** A memory host `platform` and the catalog's `catalogStores`, which the models in this Worker's memory are hosted on. */
type MemoryHost<A, E, R, E2, R2> = {
  readonly platform: Layer.Layer<A, E, R>
  readonly catalogStores: Layer.Layer<
    | DraftStore
    | ItemRowStore
    | ConfirmPlanStore
    | HeldItems
    | ItemPages
    | ImportBatchStore
    | ImportResultStore
    | TakeBackPreviewStore
    | SuggestionStore
    | Context.Service.Identifier<typeof Suggester>
    | Context.Service.Identifier<typeof SuggesterStatus>
    | Context.Service.Identifier<typeof Decider>
    | Context.Service.Identifier<typeof DeciderStatus>
    | Context.Service.Identifier<typeof TeamChannel>
    | TeamChannelSetting
    | ImportListStore,
    E2,
    R2
  >
}

/**
 * The app's models as the site's Worker reaches them: the server Api's client, built for one call (in a Worker, a
 * client's connection may not outlive the request it was made in), and a member's request handed to the member Api,
 * the only one a page reaches.
 *
 * **Details**
 *
 * `overBinding` reaches the model Worker. The in-memory host supplies the catalog's stores and model adapters,
 * including the scorer used by a suggestion pass.
 *
 * @category services
 */
export class Models extends Context.Service<Models, ModelsShape>()($I.id("Models")) {
  /**
   * Over the service binding to the model's Worker (`MODEL`):
   * every call is a request on the binding, the usage server Api's at `/usage/server` and a page's at its model's
   * member address (`/usage/member`), its body and headers as they came.
   */
  static readonly overBinding = (binding: ModelBinding) => {
    const fetch: typeof globalThis.fetch = (input, init) => binding.fetch(new Request(input, init))
    return Layer.effect(
      Models,
      Effect.gen(function* () {
        // FetchHttpClient reads its fetch reference when the RPC executes, in the caller's fiber.
        const fetchClient = yield* HttpClient.HttpClient
        const http = HttpClient.transform(fetchClient, (execute) =>
          Effect.provideService(execute, FetchHttpClient.Fetch, fetch)
        )
        // Who calls is said per call: the gateway hands on the member's cookie with each one (`ModelAllowanceOverUsage`).
        const perCall = yield* Effect.context<RpcMiddleware.ForClient<Session>>()
        const usageServer: ModelsShape["usageServer"] = UsageServerApi.clientHttp(
          `${bound}${HostedModel.serverPath("usage")}`
        ).pipe(Effect.provideService(HttpClient.HttpClient, http), Effect.provideContext(perCall))
        const catalogServer: ModelsShape["catalogServer"] = CatalogServerApi.clientHttp(
          `${bound}${HostedModel.serverPath("catalog")}`
        ).pipe(Effect.provideService(HttpClient.HttpClient, http))
        const catalogMember: ModelsShape["catalogMember"] = CatalogMemberApi.clientHttp(
          `${bound}${HostedModel.memberPath("catalog")}`
        ).pipe(Effect.provideService(HttpClient.HttpClient, http))
        const accessServer: ModelsShape["accessServer"] = AccessServerApi.clientHttp(
          `${bound}${accessServerPath}`
        ).pipe(Effect.provideService(HttpClient.HttpClient, http))
        const accessMember: ModelsShape["accessMember"] = AccessMemberApi.clientHttp(
          `${bound}${accessMemberPath}`
        ).pipe(Effect.provideService(HttpClient.HttpClient, http))
        const knowledgeServer: ModelsShape["knowledgeServer"] = KnowledgeServer.clientHttp(
          `${bound}${HostedModel.serverPath("knowledge")}`
        ).pipe(Effect.provideService(HttpClient.HttpClient, http))

        const answered = answeredOver(binding)
        const member: ModelsShape["member"] = Effect.fnUntraced(function* ({
          model,
          request,
          addressedMember
        }): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never> {
          const source = yield* webRequestOf(request)
          const path = memberForwardPath({ model, request })
          const forwarded = new Request(`${bound}${path}`, source)
          // Only the site's route may assert the member in an upgrade's address, and only the site's own call states
          // a knowledge caller.
          forwarded.headers.delete(addressedMemberHeader)
          forwarded.headers.delete(statedCallerHeader)
          if (O.isSome(addressedMember)) forwarded.headers.set(addressedMemberHeader, addressedMember.value)
          return yield* answered(forwarded)
        })
        return modelsWithAdmin({
          usageServer,
          catalogServer,
          catalogMember,
          member,
          accessServer,
          accessMember,
          knowledgeServer,
          knowledgeMember: KnowledgeMember.clientHttp(`${bound}${HostedModel.memberPath("knowledge")}`).pipe(
            Effect.provideService(HttpClient.HttpClient, http)
          ),
          issuer: O.fromUndefinedOr(binding.siteIssuer),
          admin: AccessAdminApi.clientHttp(`${bound}${accessAdminPath}`).pipe(
            Effect.provideService(HttpClient.HttpClient, http)
          )
        })
      })
    ).pipe(Layer.provide(SessionSaidPerCall), Layer.provide(FetchHttpClient.layer))
  }

  /**
   * In this Worker's memory, on a memory host `platform` and the catalog's `catalogStores`: the model Worker's own
   * composition (`modelsOn`), behind the model Worker's own sessions over the one session lookup this Worker already
   * holds, so a call is
   * judged here as it is there. Built once for the Worker's life, so the day's count lasts until the dev server
   * restarts. A live read needs a request that can be upgraded, which Effect's web adapter does not give: the Worker
   * lays `liveReadsOn` over these, and without it a live read is answered 400.
   */
  static readonly inMemoryOn = <A, E, R, E2, R2>(host: MemoryHost<A, E, R, E2, R2>) =>
    Models.overHosted().pipe(Layer.provide(Models.hostedInMemory(host)))

  /**
   * The models `inMemoryOn` hosts, on a memory host `platform` and the catalog's `catalogStores`: the model Worker's own
   * composition (`modelsOn`), behind the model Worker's own sessions over the one session lookup this Worker already
   * holds. A test that sends what the model Worker itself sends (its cron's seed) builds these once and gives them to
   * `overHosted` as well. The access and knowledge models are hosted on their stores' twins in memory.
   */
  static readonly hostedInMemory = <A, E, R, E2, R2>(host: MemoryHost<A, E, R, E2, R2>) =>
    modelsOn({
      platform: host.platform,
      sessions: Layer.effect(
        SessionLookup,
        Effect.gen(function* () {
          const lookup = yield* SessionLookup
          const verdictOf: SessionLookupShape["verdictOf"] = lookup.verdictOf
          const memberNow: SessionLookupShape["memberNow"] = lookup.memberNow
          const operatorOf: SessionLookupShape["operatorOf"] = lookup.operatorOf
          return SessionLookup.of({ verdictOf, memberNow, operatorOf })
        })
      ),
      catalogStores: host.catalogStores,
      accessStores: AccessModelStoresMemory,
      knowledgeStores: KnowledgeModelStoresMemory,
      // Every Api here runs in this one process, so a key of its own signs and checks every receipt.
      receipts: processReceiptKey
    })

  /** `Models` over the models hosted in this Worker's memory (`hostedInMemory`), each Api resolved in its own context. */
  static readonly overHosted = () =>
    Layer.effect(
      Models,
      Effect.gen(function* () {
        const perCall = yield* Effect.context<RpcMiddleware.ForClient<Session>>()
        const hosted = yield* HostedModels
        // Each hosted model's member Api, by the name its address carries, resolved in that model's own context.
        const members: R.ReadonlyRecord<HostedModel, ApiServer> = {
          usage: yield* Effect.provideContext(UsageMemberApi, hosted.usage),
          catalog: yield* Effect.provideContext(CatalogMemberApi, hosted.catalog),
          access: yield* Effect.provideContext(AccessMemberApi, hosted.access),
          knowledge: yield* Effect.provideContext(KnowledgeMember, hosted.knowledge)
        }
        const usageServer: ModelsShape["usageServer"] = UsageServerApi.clientInProcess.pipe(
          Effect.provideContext(hosted.usage),
          Effect.provideContext(perCall)
        )
        // Behind the server Api's session, as the model's Worker serves it: the agent a send names is read there.
        const catalogServer: ModelsShape["catalogServer"] = CatalogServerApi.clientInProcess.pipe(
          Effect.provideContext(hosted.catalog)
        )
        const catalogMember: ModelsShape["catalogMember"] = CatalogMemberApi.clientInProcess.pipe(
          Effect.provideContext(hosted.catalog)
        )
        const accessServer: ModelsShape["accessServer"] = AccessServerApi.clientInProcess.pipe(
          Effect.provideContext(hosted.access)
        )
        const accessMember: ModelsShape["accessMember"] = AccessMemberApi.clientInProcess.pipe(
          Effect.provideContext(hosted.access)
        )
        const knowledgeServer: ModelsShape["knowledgeServer"] = KnowledgeServer.clientInProcess.pipe(
          Effect.provideContext(hosted.knowledge)
        )

        const member: ModelsShape["member"] = Effect.fnUntraced(function* ({
          model,
          request,
          addressedMember
        }): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never> {
          // Only the site's own call states a knowledge caller: a page's never reaches the model with one.
          const own = Headers.remove(request.headers, statedCallerHeader)
          const headers = O.match(addressedMember, {
            onNone: () => Headers.remove(own, addressedMemberHeader),
            onSome: (id) => Headers.set(own, addressedMemberHeader, id)
          })
          return yield* answeredInMemory({
            serve: serveMemberRequest({ model, fetch: members[model].fetch }),
            request: request.modify({ headers, url: memberForwardPath({ model, request }) }),
            step: "Models.member"
          })
        })
        return modelsWithAdmin({
          usageServer,
          catalogServer,
          catalogMember,
          member,
          accessServer,
          accessMember,
          knowledgeServer,
          knowledgeMember: KnowledgeMember.clientInProcess.pipe(Effect.provideContext(hosted.knowledge)),
          issuer: O.none(),
          admin: AccessAdminApi.clientInProcess.pipe(Effect.provideContext(hosted.access))
        })
      })
    ).pipe(Layer.provide(SessionSaidPerCall))
}

/**
 * A request answered by an Api this Worker hosts in memory, as `request` addresses it, in a scope of its own; one the
 * Api cannot answer is a 400, with its step and the kind of failure logged.
 */
const answeredInMemory = Effect.fnUntraced(function* <E extends { readonly reason: unknown }>(call: {
  readonly serve: Effect.Effect<
    HttpServerResponse.HttpServerResponse,
    E,
    HttpServerRequest.HttpServerRequest | Scope.Scope
  >
  readonly request: HttpServerRequest.HttpServerRequest
  readonly step: string
}): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never> {
  return yield* call.serve.pipe(
    Effect.provideService(HttpServerRequest.HttpServerRequest, call.request),
    Effect.scoped,
    Effect.catch((failure) =>
      Effect.logWarning("A model's Api could not answer the call in memory").pipe(
        Effect.annotateLogs({ "app.step": call.step, "error.type": Span.errorType(failure.reason) }),
        Effect.as(HttpServerResponse.empty({ status: 400 }))
      )
    )
  )
})

/**
 * The carried headers of the request being answered, or none outside a request; read again at each yield.
 *
 * **When to use**
 *
 * Where a layer over the models sends a call as the person making the request: the model judges the session cookie
 * and the page's member header these carry itself.
 *
 * @category programs
 */
export const carriedNow: Effect.Effect<Headers.Headers> = HttpServerRequest.HttpServerRequest.pipe(
  Effect.serviceOption,
  Effect.map(O.match({ onNone: () => Headers.empty, onSome: (one) => carriedOf(one.headers) }))
)

/**
 * Names, on the request that sends a command, the flow the command starts: `domain.correlation_id`, the key the domain
 * library writes on every span of a flow (the command's, and the separate traces of the saga, policy and projection it
 * leads to), set to the id the send carries. The site never provides the library's flow, so the command's own id is
 * the flow's (`correlationFor`, Telemetry.ts of `@alchemy.run/domain`), and one search by it finds the person's request
 * and every write it led to. Written on the request's own span and the send's (`Span.onRequest`).
 *
 * @category programs
 */
export const namesFlow = (commandId: string): Effect.Effect<void> =>
  Span.onRequest({ "domain.correlation_id": commandId })

/** How long a request is kept for the background work it started: the platform's own limit after an answer. */
const settleLimit = Duration.seconds(30)

/** How often the platform is asked whether its background work is done. */
const settleTick = Duration.millis(5)

/**
 * The app's models in this Worker's memory on `Domain.InMemory`'s platform, which stamps commands with the wall clock
 * (`bun run dev`), and `settled`: done once the platform has no delivery queued or running, or after `settleLimit`.
 * The catalog's projections and queries write and read its two stores on this Worker's own D1 database, the one the
 * model's Worker is bound to when it runs.
 *
 * **Details**
 *
 * A commit forks the platform's deliveries from the request that made it through `enqueueWork`, and workerd drops a request's timers once it has answered, so a fork not yet
 * run never runs: the platform then holds itself busy for good (`draining`), every later read `atLeast` a commit
 * times out, and a group's accept never settles. The entry hands `settled` to `waitUntil` after every answer, so the
 * request that started a delivery lives until it is done.
 *
 * @category constructors
 */
export const inMemoryHost = () => {
  const made = InMemoryPlatform.make()
  const settled: Effect.Effect<void> = Effect.suspend(function wait(): Effect.Effect<void> {
    return Effect.flatMap(made.control.idle, (idle) =>
      idle ? Effect.void : settleTick.pipe(Effect.sleep, Effect.andThen(wait))
    )
  }).pipe(Effect.timeoutOption(settleLimit), Effect.asVoid)
  return { models: Models.inMemoryOn({ platform: made.layer, catalogStores: CatalogStoresD1 }), settled }
}

/**
 * Counts each model call against the signed-in organization's daily allowance. The usage model receives a
 * `TakeCall` with the current session cookie and page member header. Success yields `taken`. An exhausted
 * allowance yields `usedUp` and tells the caller when calls resume.
 *
 * **Details**
 *
 * If the usage Worker is unreachable or faults, the gateway logs a warning and returns `uncounted`.
 * The caller uses its rules without contacting the AI provider. Other command and session refusals violate
 * the signed-in caller's preconditions. Taking a call does not wait for a projected view.
 *
 * decision: 2026-12-01-when-the-ai-calls-cannot-be-counted-the-rules-answer
 *
 * @category layers
 */
export const ModelAllowanceOverUsage = Layer.effect(
  ModelAllowanceGateway,
  Effect.gen(function* () {
    const models = yield* Models
    // Its span says what the call is for, and marks the outcome `refused` when the day's allowance is used up or the call could not be counted. `Span.outcome` goes
    // before `Effect.scoped`, so it reads the answer.
    const take: ModelAllowanceGatewayShape["take"] = Effect.fn("ModelAllowance.take")(
      function* (purpose: ModelCallPurpose): Effect.fn.Return<AllowanceAnswer, never, CurrentActor | Scope.Scope> {
        const actor = yield* CurrentActor
        const headers = yield* carriedNow
        const server = yield* models.usageServer
        return yield* server.TakeCall({ organizationId: actor.organizationId, purpose }, { headers }).pipe(
          Effect.as(taken),
          // Said once, with what the call was for: the rules then answer in the model's place.
          Effect.catchTag("DayUsedUp", () =>
            Effect.as(
              Span.line("The day's AI calls are used up", { "app.ai.purpose": modelCallPurposeNotation[purpose] }),
              usedUp(usedUpSentence)
            )
          ),
          Effect.catchTags({
            NotSignedIn: () =>
              Effect.die(
                Invariant.make({ message: "ModelAllowance.take: the usage model refused the asker's session" })
              ),
            NotPermitted: () =>
              Effect.die(
                Invariant.make({ message: "ModelAllowance.take: a signed-in asker was not permitted a call" })
              ),
            AllowanceNotFound: () =>
              Effect.die(
                Invariant.make({ message: "ModelAllowance.take: the asker's own organization has no allowance" })
              )
          }),
          // Not counted: the model is not asked, and the askers answer by their rules with the sentence that says so.
          Effect.catch((failure) =>
            Effect.as(
              Effect.logWarning("The day's AI calls could not be counted").pipe(
                Effect.annotateLogs({
                  "app.ai.purpose": modelCallPurposeNotation[purpose],
                  "error.type": Span.errorType(failure)
                })
              ),
              uncounted(uncountedSentence)
            )
          )
        )
      },
      <E, R>(effect: Effect.Effect<AllowanceAnswer, E, R>, purpose: ModelCallPurpose) =>
        effect.pipe(
          Span.before({ "app.ai.purpose": modelCallPurposeNotation[purpose] }),
          Span.outcome<AllowanceAnswer>((answer) => !AllowanceAnswer.guards.Taken(answer)),
          Effect.scoped
        )
    )
    return ModelAllowanceGateway.of({ take })
  })
)

/** The refusals a read of the import's last change is answered with; anything else is a defect. */
const NotFoundOrNotPermitted = S.Union([ImportNotFound, NotPermitted]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** The refusals a staging's send is answered with; anything else is a defect. */
const StagingRefused = S.Union([ImportNotFound, NotPermitted, NotUploading]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/**
 * Maps an unreachable catalog Worker or a failed model operation to `StorageUnavailable`, preserving the
 * distinction between a read and a write. An existing storage refusal passes through unchanged.
 *
 * **When to use**
 *
 * As the last handler of a call to a model, after the refusals the call declares are let through typed.
 *
 * **Details**
 *
 * decision: 2026-12-01-the-model-workers-faults-are-the-records-not-reached
 *
 * @category combinators
 */
export const workerFailed =
  ({ step, during }: { readonly step: string; readonly during: StorageStep }) =>
  (failure: unknown): Effect.Effect<never, StorageUnavailable> =>
    StorageUnavailable.is(failure)
      ? Effect.fail(failure)
      : Effect.logWarning("The catalog model's Worker failed").pipe(
          Effect.annotateLogs("app.step", step),
          Effect.andThen(Effect.fail(StorageUnavailable.make({ during })))
        )

/** The refusals the access model answers a founding with, read by their tag; anything else is a defect of the call. */
const FoundingRefused = S.Union([...FoundOrganization.Command.rejects]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** Both transports expose the same clients and send founding through the access admin API. */
const modelsWithAdmin = ({ admin, issuer, ...clients }: Omit<ModelsShape, "found"> & FoundingClient): ModelsShape =>
  Models.of({ ...clients, found: foundOver({ admin, issuer }) })

interface FoundingClient {
  readonly issuer: O.Option<string>
  readonly admin: Effect.Effect<ClientOf<typeof AccessAdminApi>, never, Scope.Scope>
}

/**
 * `found` over the access model's admin Api, however this Worker reaches it: the founding sent with only the headers
 * a model call carries, its declared refusals typed, anything else the records not reached.
 */
const foundOver = ({ admin, issuer }: FoundingClient): ModelsShape["found"] =>
  Effect.fn("Models.found")(function* ({
    commandId,
    command,
    headers
  }): Effect.fn.Return<void, FoundOrganization.Refusal | StorageUnavailable, Scope.Scope> {
    const client = yield* admin
    // Never copy a caller-supplied issuer or identity. Only the admin RPC carries the bearer.
    const credentials = O.match(Headers.get(headers, "authorization"), {
      onNone: () => carriedOf(headers),
      onSome: (authorization) => Headers.fromInput({ authorization, ...R.getSomes({ [foundingIssuerHeader]: issuer }) })
    })
    yield* client
      .FoundOrganization(command, { commandId, headers: credentials })
      .pipe(Effect.catchIf(FoundingRefused.is, Effect.fail, workerFailed({ step: "Models.found", during: "Write" })))
  }, Effect.scoped)

/**
 * Sends the staging command as the current session and waits for its D1 projection before the finish answers.
 *
 * @category layers
 */
export const StageUploadOverCatalog = Layer.effect(
  StageUpload,
  Effect.gen(function* () {
    const models = yield* Models
    // The upload becoming an import, as the store's own finish said it before the host took the write: which import,
    // and how it ended.
    const staged: {
      (
        staging: Parameters<StageUploadShape["stage"]>[0]
      ): <E, R>(effect: Effect.Effect<void, E, R>) => Effect.Effect<void, E, Exclude<R, Scope.Scope>>
      <E, R>(
        effect: Effect.Effect<void, E, R>,
        staging: Parameters<StageUploadShape["stage"]>[0]
      ): Effect.Effect<void, E, Exclude<R, Scope.Scope>>
    } = dual(
      2,
      <E, R>(
        effect: Effect.Effect<void, E, R>,
        staging: Parameters<StageUploadShape["stage"]>[0]
      ): Effect.Effect<void, E, Exclude<R, Scope.Scope>> =>
        effect.pipe(
          Span.before({ "import.id": staging.upload.id }),
          Span.after(() => ({ "import.result": "finished" })),
          Span.outcome(),
          Effect.scoped
        )
    )
    const stage: StageUploadShape["stage"] = Effect.fn("StageUpload.stage")(
      function* ({
        upload,
        table,
        actor
      }): Effect.fn.Return<void, Forbidden | UploadNotFound | StorageUnavailable, Scope.Scope> {
        const headers = yield* carriedNow
        const server = yield* models.catalogServer
        const member = yield* models.catalogMember
        yield* namesFlow(upload.id)
        const columns = yield* ColumnsText.encodeEffect(fieldColumnsOf(matchColumns({ table, choices: [] }))).pipe(
          Effect.catchTag("SchemaError", () =>
            Effect.die(Invariant.make({ message: "The upload's field columns, matched by the app, did not encode" }))
          )
        )
        const recorded = server
          .StageImport(
            { importId: upload.id, fileName: table.fileName, rows: table.rows.length, columns },
            { commandId: upload.id, headers }
          )
          .pipe(
            Effect.flatMap((receipt) =>
              member.ImportReview({ importId: upload.id }, { atLeast: receipt.commits, headers })
            )
          )
        yield* recorded.pipe(
          Effect.asVoid,
          Effect.catchIf(StagingRefused.is, Effect.fail, workerFailed({ step: "StageUpload.stage", during: "Write" })),
          Effect.catchTags({
            ImportNotFound: () =>
              Effect.fail(
                UploadNotFound.make({
                  detail: ReviewFailure.cases.MissingUpload.make({})
                })
              ),
            // No upload on its way for this member is read in the words of a missing upload.
            NotUploading: () =>
              Effect.fail(
                UploadNotFound.make({
                  detail: ReviewFailure.cases.MissingUpload.make({})
                })
              ),
            NotPermitted: () =>
              Effect.fail(
                Forbidden.make({
                  detail: AccessReason.cases.FinishUpload.make({ organization: actor.organizationName }),
                  required: "editor"
                })
              )
          })
        )
      },
      staged<Forbidden | UploadNotFound | StorageUnavailable, Scope.Scope>
    )
    return StageUpload.of({ stage })
  })
)

/** The refusals an upload's begin and cancel are answered with; anything else is a defect of the send. */
const UploadRefused = S.Union([NotPermitted, AlreadyBegun, NotUploading]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** A model that refuses an editor the upload the site let them begin or cancel: the editor role is asked for. */
const needsEditor = (actor: Member): Effect.Effect<never, Forbidden> =>
  Effect.fail(
    Forbidden.make({
      detail: AccessReason.cases.NeedsEditor.make({ organization: actor.organizationName }),
      required: "editor"
    })
  )

/**
 * Sends an upload's beginning and its cancelling to the catalog's model as the current session, before the endpoint
 * writes or deletes the pieces.
 *
 * **Details**
 *
 * A begin goes under the command id `upload:<key>` and a cancel under `discard:<id>`, so either sent again is answered
 * with the first receipt. `AlreadyBegun` is an upload the model already holds and `NotUploading` one it holds as not on
 * its way: neither is a failure of the request, and the endpoint goes on.
 *
 * @category layers
 */
export const UploadCommandsOverCatalog = Layer.effect(
  UploadCommands,
  Effect.gen(function* () {
    const models = yield* Models
    const begun: UploadCommandsShape["begun"] = Effect.fn("UploadCommands.begun")(function* ({
      uploadId,
      key,
      rows,
      pieces,
      actor
    }): Effect.fn.Return<void, Forbidden | StorageUnavailable> {
      const headers = yield* carriedNow
      const commandId = `upload:${key}`
      yield* namesFlow(commandId)
      const sent = Effect.flatMap(models.catalogServer, (server) =>
        server.BeginUpload({ uploadId, rows, pieces }, { commandId, headers })
      )
      yield* sent.pipe(
        Effect.asVoid,
        Effect.scoped,
        Effect.catchIf(UploadRefused.is, Effect.fail, workerFailed({ step: "UploadCommands.begun", during: "Write" })),
        Effect.catchTags({
          AlreadyBegun: () => Effect.void,
          NotUploading: () => Effect.void,
          NotPermitted: () => needsEditor(actor)
        })
      )
    })
    const discarded: UploadCommandsShape["discarded"] = Effect.fn("UploadCommands.discarded")(function* ({
      uploadId,
      actor
    }): Effect.fn.Return<void, Forbidden | StorageUnavailable> {
      const headers = yield* carriedNow
      const commandId = `discard:${uploadId}`
      yield* namesFlow(commandId)
      const sent = Effect.flatMap(models.catalogServer, (server) =>
        server.DiscardUpload({ uploadId }, { commandId, headers })
      )
      yield* sent.pipe(
        Effect.asVoid,
        Effect.scoped,
        Effect.catchIf(
          UploadRefused.is,
          Effect.fail,
          workerFailed({ step: "UploadCommands.discarded", during: "Write" })
        ),
        Effect.catchTags({
          AlreadyBegun: () => Effect.void,
          NotUploading: () => Effect.void,
          NotPermitted: () => needsEditor(actor)
        })
      )
    })
    return UploadCommands.of({ begun, discarded })
  })
)

/** What the model holds of an import, for a log beside D1's counts. */
const heldCounts = ImportState.State.match({
  Unstaged: () => ({ status: "Unstaged" }),
  Open: (open) => ({ status: "Open", inForce: open.inForce, replaced: open.replaced }),
  Imported: (imported) => ({ status: "Imported", inForce: imported.inForce, replaced: imported.replaced }),
  TakenBack: (takenBack) => ({ status: "TakenBack", inForce: takenBack.inForce, replaced: takenBack.replaced }),
  Removed: () => ({ status: "Removed" })
})

/** The refusals a confirm's send is answered with, and the wait for `DraftRows` before it. */
const ConfirmRefusal = S.Union([
  ConfirmPlanExpired,
  ConfirmStillSaving,
  ImportNotFound,
  ItemsStillBeingWritten,
  NotOpen,
  NotPermitted,
  NotWhatWasShown,
  PlanBehind,
  ReviewMovedOn,
  StillBeingTakenBack
]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)
/** The refusals a take-back's send is answered with. */
const TakeBackRefusal = S.Union([
  ImportNotFound,
  ItemsStillBeingWritten,
  MoreKeptThanInForce,
  NotImported,
  NotPermitted,
  ReviewMovedOn
]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)
/** The refusals a reopen's send is answered with. */
const ReopenRefusal = S.Union([
  ImportNotFound,
  ItemsStillBeingWritten,
  NotClosed,
  NotPermitted,
  ReviewMovedOn,
  StillBeingTakenBack
]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)
/** The refusals a removal's send is answered with. */
const RemoveRefusal = S.Union([HasItemsInForce, ImportNotFound, NotOpen, NotPermitted, ReviewMovedOn]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)
/**
 * Sends import commands as the person making the request. Confirm, Take back and Remove run on the server Api, and reopen runs on the member API.
 * Each send is answered only once `DraftRows` has handled what it recorded (`ImportReview` with the receipt), so the
 * view the endpoint then answers names the import's new last change. A refusal the endpoint says in words comes back
 * typed; anything else (a model that cannot be reached, a count the model finds not adding up) is a defect, said as a
 * 500 with nothing written in D1. The one thing not to break: every send carries the press's own command id, so a
 * press sent again is answered with the first receipt.
 *
 * @category layers
 */
export const ImportCommandsOverCatalog = Layer.effect(
  ImportCommands,
  Effect.gen(function* () {
    const models = yield* Models
    const imports = yield* ImportStore
    const drafts = yield* DraftStore
    const plans = yield* ConfirmPlanStore
    const itemRows = yield* ItemRowStore
    const heldItems = yield* HeldItems
    const itemOrigins = yield* ItemOrigins
    const sessions = yield* SessionLookup

    // The items the review compares the rows against, as stored now, with their ids and revisions.
    const storedFor: {
      (
        organizationId: Member["organizationId"]
      ): (importId: ImportId) => Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
      (
        importId: ImportId,
        organizationId: Member["organizationId"]
      ): Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
    } = dual(
      2,
      (
        importId: ImportId,
        organizationId: Member["organizationId"]
      ): Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable> =>
        Effect.flatMap(drafts.compared({ importId }), (compared) =>
          imports.storedAmong(A.dedupe(A.map(compared.storedItems, skuKey)), organizationId)
        )
    )
    // Waits until `DraftRows` has handled what the receipt recorded. A read that is refused or times out is logged:
    // the command is recorded either way, and the endpoint answers from what D1 holds.
    const settled = Effect.fnUntraced(function* ({
      importId,
      commits,
      headers
    }: {
      readonly importId: ImportId
      readonly commits: Query.AtLeastInput
      readonly headers: Headers.Headers
    }): Effect.fn.Return<void, never, Scope.Scope> {
      const member = yield* models.catalogMember
      yield* member.ImportReview({ importId }, { atLeast: commits, headers }).pipe(
        Effect.asVoid,
        Effect.catch(() => Effect.logWarning("The import's rows did not catch up with its command"))
      )
    })
    // The import's last change as the model holds it, for confirm and reopen; an import it has no record of is not found.
    const lastChange = Effect.fnUntraced(function* ({
      importId,
      headers
    }: {
      readonly importId: ImportId
      readonly headers: Headers.Headers
    }): Effect.fn.Return<number, ImportNotFound | NotPermitted | StorageUnavailable, Scope.Scope> {
      const member = yield* models.catalogMember
      const state = yield* member.ImportStatus.get(importId, { headers, atLeast: [] }).pipe(
        Effect.catchIf(
          NotFoundOrNotPermitted.is,
          Effect.fail,
          workerFailed({ step: "ImportCommands.lastChange", during: "Read" })
        )
      )
      const held = O.filter(O.fromNullOr(state), ImportState.isAnyOf(["Open", "Imported", "TakenBack"]))
      if (O.isNone(held)) return yield* ImportNotFound.make({ reason: NoImportThere })
      return held.value.changes
    })

    // Whether an import the model holds is still writing one of `items`, which `ItemRows` holds no row of: a confirm
    // that would replace one is refused until it is written. An item stored before the model is of no import it holds.
    // decision: 2026-12-15-a-confirm-waits-for-the-items-still-being-written
    const stillWriting = Effect.fnUntraced(function* ({
      organizationId,
      items,
      headers
    }: {
      readonly organizationId: Member["organizationId"]
      readonly items: ReadonlyArray<ItemInstance>
      readonly headers: Headers.Headers
    }): Effect.fn.Return<boolean, StorageUnavailable, Scope.Scope> {
      const origins = yield* itemOrigins.heldImports({ organizationId, items })
      if (A.isReadonlyArrayEmpty(origins)) return false
      const member = yield* models.catalogMember
      const states = yield* Effect.forEach(
        A.dedupe(A.map(origins, (origin) => origin.importId)),
        (importId) =>
          member.ImportStatus.get(importId, { headers, atLeast: [] }).pipe(
            Effect.map(O.fromNullOr),
            // An import the person cannot read is not one this confirm waits for.
            Effect.catchIf(
              NotFoundOrNotPermitted.is,
              () => Effect.succeedNone,
              workerFailed({ step: "ImportCommands.stillWriting", during: "Read" })
            )
          ),
        { concurrency: 1 }
      )
      return A.some(A.getSomes(states), ImportState.itemsBeingWritten)
    }, Effect.scoped)

    // The import as the model holds it now, for a bridge that compares it with D1; none if the model has no record or the read fails.
    const heldNow = Effect.fnUntraced(function* ({
      importId,
      headers
    }: {
      readonly importId: ImportId
      readonly headers: Headers.Headers
    }): Effect.fn.Return<O.Option<ImportState.State>, never, Scope.Scope> {
      const member = yield* models.catalogMember
      return yield* member.ImportStatus.get(importId, { headers, atLeast: [] }).pipe(
        Effect.map(O.fromNullOr),
        Effect.catch(() =>
          Effect.as(Effect.logWarning("The import's state could not be read from the model"), O.none())
        )
      )
    })
    // D1 may proceed on a count mismatch. Log both views so the discrepancy can be investigated.
    // Confirms must still pass the concurrent-press check.
    // decision: 2026-11-30-when-the-model-and-d1-disagree-d1-wins-and-it-is-logged
    const disagreed = Effect.fnUntraced(function* ({
      importId,
      press,
      headers,
      refused,
      d1
    }: {
      readonly importId: ImportId
      readonly press: string
      readonly headers: Headers.Headers
      /** The model's refusal, identified in the log by its tag. */
      readonly refused: HasItemsInForce | ImportNotFound | MoreKeptThanInForce | NotImported | NotOpen | NotPermitted
      readonly d1:
        | { readonly status: "open"; readonly inForce?: number }
        | { readonly kept: number; readonly keptReplaced: number }
    }): Effect.fn.Return<void, never, Scope.Scope> {
      const held = yield* heldNow({ importId, headers })
      const counts = Formatter.formatJson({
        d1,
        model: O.match(held, { onNone: () => ({ status: "no record" }), onSome: heldCounts })
      })
      yield* Effect.logWarning(`The catalog's model and D1 disagree: D1's write goes ahead ${counts}`).pipe(
        Effect.annotateLogs({
          "import.id": importId,
          "domain.correlation_id": press,
          "error.type": Span.errorType(refused)
        })
      )
    })

    const press: ImportCommandsShape["press"] = Effect.fn("ImportCommands.press")(function* ({
      importId,
      actor
    }): Effect.fn.Return<O.Option<PressPicture>> {
      return yield* pressPicture({ importId, readStoredItems: storedFor(importId, actor.organizationId) }).pipe(
        Effect.provideService(DraftStore, drafts),
        Effect.map((picture) => O.some(PressPicture.make(picture))),
        // An import the model's rows do not hold (staged before it, or by a server without it) names no press.
        Effect.catchCause((cause) =>
          Effect.as(Effect.logWarning("No press could be read for the import", cause), O.none())
        )
      )
    })

    const confirm: ImportCommandsShape["confirm"] = Effect.fn("ImportCommands.confirm")(function* ({
      importId,
      actor,
      commandId,
      seen,
      shown
    }): Effect.fn.Return<LineKept, ConfirmRefused | StorageUnavailable, Scope.Scope> {
      const headers = yield* carriedNow
      const server = yield* models.catalogServer
      const command = yield* prepareConfirm({
        importId,
        organizationId: actor.organizationId,
        commandId,
        seen,
        shown,
        readLastChange: lastChange({ importId, headers }),
        readStoredItems: storedFor(importId, actor.organizationId),
        readWriting: (items) => stillWriting({ organizationId: actor.organizationId, items, headers }),
        readAuthor: (memberId) =>
          Effect.map(
            sessions.memberNow({ id: MemberId.make(memberId), organizationId: actor.organizationId }),
            O.map((member) => member.name)
          )
      }).pipe(
        Effect.provideService(DraftStore, drafts),
        Effect.provideService(ConfirmPlanStore, plans),
        Effect.provideService(ItemRowStore, itemRows)
      )
      yield* namesFlow(commandId)
      return yield* server.ConfirmImport(command, { commandId, headers }).pipe(
        Effect.catchIf(
          ConfirmRefusal.is,
          Effect.fail,
          workerFailed({ step: "ImportCommands.confirm", during: "Write" })
        ),
        Effect.tapErrorTag("NotOpen", (refused) =>
          disagreed({ importId, press: commandId, headers, refused, d1: { status: "open" } })
        ),
        // Taken: the model recorded this press, and keeps its line once the items are written.
        Effect.flatMap((receipt) => settled({ importId, commits: receipt.commits, headers })),
        Effect.as<LineKept>(LineKept.Enum.ByTheModel),
        // Closed by this press's own confirm, whose D1 write has not landed, or by another press's whose write is known
        // to have failed (its "Import failed, nothing was written" line is stored): D1 writes this press now. Closed by
        // another press's still being written (two tabs at once): this one is refused, and D1 writes only the press the
        // model took.
        // decision: 2026-11-30-of-two-confirms-at-once-only-the-model-s-press-is-written
        Effect.catchTag("NotOpen", (refused) =>
          Effect.flatMap(heldNow({ importId, headers }), (held) => {
            const standing = held.pipe(
              O.filter(ImportState.guards.Imported),
              O.flatMap((state) => state.confirmedPlan)
            )
            if (O.contains(standing, commandId)) return Effect.succeed<LineKept>(LineKept.Enum.ByTheModel)
            if (O.isNone(standing)) return Effect.fail(refused)
            // Let through over a press whose write failed: the model still holds that press's confirm and keeps no
            // line for this one, so D1's write keeps it.
            // decision: 2026-12-10-an-activity-line-is-tied-to-its-press
            return Effect.flatMap(
              imports.confirmFailed({ confirm: standing.value, organizationId: actor.organizationId }),
              (failedBefore) =>
                failedBefore ? Effect.succeed<LineKept>(LineKept.Enum.WithTheWrite) : Effect.fail(refused)
            )
          })
        )
      )
    }, Effect.scoped)

    const takeBack: ImportCommandsShape["takeBack"] = Effect.fn("ImportCommands.takeBack")(function* ({
      importId,
      commandId,
      seen,
      counts
    }): Effect.fn.Return<void, TakeBackRefused | StorageUnavailable, Scope.Scope> {
      const headers = yield* carriedNow
      const server = yield* models.catalogServer
      yield* namesFlow(commandId)
      const receipt = yield* server
        .TakeBackImport(
          { importId, seen, kept: counts.kept, keptReplaced: counts.keptReplaced },
          { commandId, headers }
        )
        .pipe(
          Effect.catchIf(
            TakeBackRefusal.is,
            Effect.fail,
            workerFailed({ step: "ImportCommands.takeBack", during: "Write" })
          ),
          Effect.tapError((refused) =>
            TakeBackRefusal.is(refused) && TakeBackRefusal.isAnyOf(["MoreKeptThanInForce", "NotImported"])(refused)
              ? disagreed({
                  importId,
                  press: commandId,
                  headers,
                  refused,
                  d1: { kept: counts.kept, keptReplaced: counts.keptReplaced }
                })
              : Effect.void
          )
        )
      yield* settled({ importId, commits: receipt.commits, headers })
    }, Effect.scoped)

    // As the person taking the import back. Each removal the model refuses, or keeps as changed since, is logged with
    // the item's send id; any other fault is logged once and the run answers nothing removed. Then waits until
    // `ItemRows` has written what was removed, so the Items page read after the take-back no longer lists it.
    // decision: 2026-12-15-a-take-back-removes-the-seeded-items-too
    const takeBackSeeded: ImportCommandsShape["takeBackSeeded"] = Effect.fn("ImportCommands.takeBackSeeded")(
      function* ({ importId, organizationId, takeBack }): Effect.fn.Return<SeededTakeBack, never, Scope.Scope> {
        const headers = yield* carriedNow
        const server = yield* models.catalogServer
        const member = yield* models.catalogMember
        const removed = yield* Ref.make<ReadonlyArray<Query.AtLeast>>([])
        const remove = ({
          command,
          commandId
        }: {
          readonly command: RemoveItem.Command
          readonly commandId: string
        }): Effect.Effect<SeededRemoval> =>
          server.RemoveItem(command, { commandId, headers }).pipe(
            Effect.tap((receipt) => Ref.update(removed, (all) => A.appendAll(all, receipt.commits))),
            Effect.flatMap((receipt) =>
              RemoveItem.Outcome.is.Removed(receipt.reply.outcome)
                ? Effect.succeed(SeededRemoval.Enum.Removed)
                : Effect.as(
                    Effect.logWarning(
                      "The catalog's model kept an item the take-back removed from D1: it changed since"
                    ),
                    SeededRemoval.Enum.Kept
                  )
            ),
            Effect.catch((refused) =>
              Effect.as(
                Effect.logWarning("The catalog's model refused to remove an item the take-back removed from D1").pipe(
                  Effect.annotateLogs("error.type", Span.errorType(refused))
                ),
                SeededRemoval.Enum.Refused
              )
            ),
            Effect.annotateLogs({ "import.id": importId, "domain.correlation_id": commandId })
          )
        // The SKUs' keys D1 still holds after the take-back: a changed record it kept, named, stays in the model.
        const stored = (keys: ReadonlyArray<string>) =>
          Effect.map(imports.storedAmong(keys, organizationId), (items) => A.map(items, skuKey))
        const totals = yield* removeSeeded({ organizationId, importId, takeBack, stored, remove }).pipe(
          Effect.provideService(HeldItems, heldItems),
          Effect.catchTag("StorageUnavailable", (failure) =>
            Effect.as(
              Effect.logWarning("The take-back could not read the items the model holds of the import").pipe(
                Effect.annotateLogs({ "app.storage.during": failure.during })
              ),
              nothingTakenBack
            )
          )
        )
        const commits = yield* Ref.get(removed)
        if (A.isReadonlyArrayNonEmpty(commits)) {
          yield* member.ItemFacets({}, { atLeast: commits, headers }).pipe(
            Effect.asVoid,
            Effect.catch(() =>
              Effect.logWarning("The Items page's rows did not catch up with the take-back's removals")
            )
          )
        }
        // Said only where a removal was sent: a take-back that found none of its items in the model logs nothing.
        if (totals.removed + totals.kept + totals.refused > 0) {
          yield* Effect.logInfo(
            `The take-back removed ${totals.removed} seeded items from the catalog's model; ${totals.kept} kept, ${totals.refused} refused, ${totals.stillStored} still stored`
          ).pipe(Effect.annotateLogs({ "import.id": importId, "domain.correlation_id": takeBack }))
        }
        return totals
      },
      Effect.scoped,
      // D1's take-back is written: a fault here is logged, and the request answers the import as it now is.
      Effect.catchDefect(() =>
        Effect.as(Effect.logWarning("The take-back's removal of the seeded items failed"), nothingTakenBack)
      ),
      Effect.annotateLogs("app.step", "ImportCommands.takeBackSeeded")
    )

    // Read as the person whose request asks. An import the model has no record of (staged before it) answers false
    // with nothing logged, since every read of such an import asks; any other failed read is logged and answers false,
    // so nothing is finished on it and the request goes on.
    const heldTakenBack: ImportCommandsShape["heldTakenBack"] = Effect.fn("ImportCommands.heldTakenBack")(function* ({
      importId
    }): Effect.fn.Return<TakeBackHeld, never, Scope.Scope> {
      const headers = yield* carriedNow
      const member = yield* models.catalogMember
      const held = yield* member.ImportStatus.get(importId, { headers, atLeast: [] }).pipe(
        Effect.map(O.fromNullOr),
        Effect.catchIf(
          NotFoundOrNotPermitted.is,
          () => Effect.succeedNone,
          () =>
            Effect.as(
              Effect.logWarning("The import's state could not be read from the model").pipe(
                Effect.annotateLogs("import.id", importId)
              ),
              O.none<ImportState.State>()
            )
        )
      )
      return held.pipe(
        O.filter(ImportState.guards.TakenBack),
        O.match({
          onNone: () => TakeBackHeld.Enum.NotHeld,
          onSome: (state) =>
            ImportState.itemsBeingTakenBack(state) ? TakeBackHeld.Enum.Walking : TakeBackHeld.Enum.Walked
        })
      )
    }, Effect.scoped)

    const reopen: ImportCommandsShape["reopen"] = Effect.fn("ImportCommands.reopen")(function* ({
      importId,
      commandId
    }): Effect.fn.Return<void, ReopenRefused | StorageUnavailable, Scope.Scope> {
      const headers = yield* carriedNow
      const member = yield* models.catalogMember
      const seen = yield* lastChange({ importId, headers })
      yield* namesFlow(commandId)
      const receipt = yield* member
        .ReopenImport({ importId, seen }, { commandId, headers })
        .pipe(
          Effect.catchIf(
            ReopenRefusal.is,
            Effect.fail,
            workerFailed({ step: "ImportCommands.reopen", during: "Write" })
          )
        )
      yield* settled({ importId, commits: receipt.commits, headers })
    }, Effect.scoped)

    const remove: ImportCommandsShape["remove"] = Effect.fn("ImportCommands.remove")(function* ({
      importId,
      commandId,
      seen
    }): Effect.fn.Return<void, RemoveRefused | StorageUnavailable, Scope.Scope> {
      const headers = yield* carriedNow
      const server = yield* models.catalogServer
      yield* namesFlow(commandId)
      const receipt = yield* server.RemoveImport({ importId, seen }, { commandId, headers }).pipe(
        Effect.catchIf(RemoveRefusal.is, Effect.fail, workerFailed({ step: "ImportCommands.remove", during: "Write" })),
        // The endpoint asked D1 first: it holds the import open, with no confirm standing and no item in force.
        Effect.tapError((refused) =>
          RemoveRefusal.is(refused) && RemoveRefusal.isAnyOf(["HasItemsInForce", "NotOpen"])(refused)
            ? disagreed({
                importId,
                press: commandId,
                headers,
                refused,
                d1: { status: "open", inForce: 0 }
              })
            : Effect.void
        )
      )
      // Answered `ImportNotFound` once `DraftRows` removed the rows, which the wait logs and lets pass.
      yield* settled({ importId, commits: receipt.commits, headers })
    }, Effect.scoped)

    return ImportCommands.of({
      press,
      confirm,
      takeBack,
      takeBackSeeded,
      heldTakenBack,
      reopen,
      remove
    })
  })
)

/**
 * The refusals an item's edit is answered with by the model, with another edit on the same revision that took its
 * command id first; anything else is a fault of its Worker.
 */
const EditRefusal = S.Union([EditItem.ItemChanged, ItemNotFound, NotPermitted, CommandIdReused]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/** The item an edit asks for, read as the Items page reads it: its SKU, exactly, on the first page. */
const pageOfSku = (sku: string): ItemQuery =>
  ItemQuery.make({
    page: 1,
    perPage: 10,
    sorting: [],
    filters: [ItemFilter.make({ id: "sku", value: sku, variant: "text", operator: "eq" })],
    joinOperator: "and",
    search: ""
  })

/** The item with the values an edit gives it: every value of the edit but the revision it was made on and the SKU. */
const editedOf = (input: { readonly item: StoredItem; readonly edit: ItemEdit }): StoredItem =>
  StoredItem.make(Struct.assign(input.item, Struct.omit(input.edit, ["revision", "sku"])))

/**
 * Sends a person's edit of one item to the catalog's model as `EditItem`, as the person making the request, and answers
 * the item as the Items page reads it after the edit, with the item it was made on.
 *
 * **Details**
 *
 * The version `ItemRows` last wrote for the item is read first, then the item as the Items page reads it (`ItemsPage`,
 * its SKU exactly), so the item is never older than the version the edit is sent on. An edit that says what the item
 * already says answers it as it is: the same edit sent again after it was taken records nothing. An edit made on
 * another revision is refused with the item as it is. Otherwise `EditItem` is
 * sent on that version, under a command id made from the item and that version, so the same edit sent again is
 * answered with the first receipt; the answer waits until `ItemRows` has written it (`atLeast`), so the page read next
 * shows it and a second edit is made on the revision this one gave. A refusal of the model (another edit took the
 * version first, a take-back removed the item, or another edit on the same revision took its command id) is said as
 * the endpoint says it, with the item read again.
 *
 * **Gotchas**
 *
 * If `ItemRows` has not written the edit when the wait ends, the edit is recorded all the same, and the item answered
 * is the one the edit gives, one revision on, as `ItemRows` will write it.
 *
 * @category layers
 */
export const ItemCommandsOverCatalog = Layer.effect(
  ItemCommands,
  Effect.gen(function* () {
    const models = yield* Models
    const itemRows = yield* ItemRowStore

    const edit: ItemCommandsShape["edit"] = Effect.fn("ItemCommands.edit")(function* ({
      id,
      edit,
      actor
    }): Effect.fn.Return<EditTaken, ContractItemChanged | ContractItemNotFound | StorageUnavailable, Scope.Scope> {
      const { organizationId } = actor
      const sku = skuKey(edit)
      const key = itemInstanceOf({ organizationId, sku })
      const missing = ContractItemNotFound.make({
        reason: "This item is not in your organization any more: the import that created it was taken back."
      })
      const changedTo = (now: StoredItem) =>
        ContractItemChanged.make({ reason: `Someone changed ${now.sku} while you were editing it.`, item: now })
      // The id the page names an item by is worked out from its instance: an id this SKU does not give names nothing.
      if (itemIdOf(key) !== id) return yield* missing
      const headers = yield* carriedNow
      const member = yield* models.catalogMember
      const server = yield* models.catalogServer
      // The item as the Items page reads it, after `atLeast`; none when the model holds no row of it.
      const readItem = (atLeast: Query.AtLeastInput) =>
        member.ItemsPage(pageOfSku(edit.sku), { atLeast, headers }).pipe(
          Effect.map((page) => A.findFirst(page.data, (item) => item.id === id)),
          Effect.catch(workerFailed({ step: "ItemCommands.edit", during: "Read" }))
        )
      // The version first, then the item at least as late: a change that lands between the two reads gives the item a
      // revision past the one the person saw, so the edit is refused here, and one that lands after both is refused by
      // the model on the version. Never an item older than the version it is sent on.
      const versions = yield* itemRows.versions([key], organizationId)
      const held = yield* readItem([])
      if (O.isNone(held)) return yield* missing
      const now = held.value
      if (sameAsEdit(now, edit)) return EditTaken.make({ before: now, item: now })
      if (now.revision !== edit.revision) return yield* changedTo(now)
      const version = HashMap.get(versions, key)
      if (O.isNone(version)) return yield* missing
      const after = editedOf({ item: now, edit })
      const fields = yield* ItemFields.WriteFromJson.encodeEffect(fieldsOf(after)).pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.die(Invariant.make({ message: "An edited item's record, read from the model, did not encode" }))
        )
      )
      // The aisle as the item's row holds it: its schema reads a label never given as empty.
      const { aisle } = yield* S.decodeEffect(S.Struct({ aisle: ItemRow.fields.aisle }))(
        R.getSomes({ aisle: after.aisleLabel })
      ).pipe(
        Effect.catchTag("SchemaError", () =>
          Effect.die(Invariant.make({ message: "An edit's aisle label did not read as a row's" }))
        )
      )
      // A version is at most 64 characters: the edit is named by the item's id (36) and the revision it was made on,
      // so the same edit sent again names the same command.
      const commandId = `edit/${id}/${edit.revision}`
      yield* namesFlow(commandId)
      // Refused by the model: said with the item as it is now, or as gone when the model holds it no more.
      const refused = Effect.flatMap(
        readItem([]),
        O.match({
          onNone: () => Effect.fail<ContractItemChanged | ContractItemNotFound>(missing),
          onSome: (item) => Effect.fail<ContractItemChanged | ContractItemNotFound>(changedTo(item))
        })
      )
      const receipt = yield* server
        .EditItem(
          { organizationId, sku, expect: version.value, fields, aisle, version: commandId },
          { commandId, headers }
        )
        .pipe(
          // Another edit took the version first, the item was removed, or another edit on the same revision took its
          // command id: said once, with the item as it is now. Anything else is a fault of the Worker.
          Effect.catchIf(EditRefusal.is, () => refused, workerFailed({ step: "ItemCommands.edit", during: "Write" }))
        )
      // The item as ItemRows wrote it; when its row has not caught up, the item the edit gives, one revision on.
      const item = yield* readItem(receipt.commits).pipe(
        Effect.flatMap(Effect.fromOption),
        Effect.catch(() =>
          Effect.as(
            Effect.logWarning("The item's row did not catch up with its edit; the edit is recorded"),
            StoredItem.make(Struct.assign(after, { revision: now.revision + 1 }))
          )
        )
      )
      return EditTaken.make({ before: now, item })
    }, Effect.scoped)

    return ItemCommands.of({ edit })
  })
)

/** A people read the model's rows did not catch up for in time: the act stands, and the handler says so. */
const isConsistencyTimeout = S.is(ConsistencyTimeout)

/** An add's refusals as the access model declares them; anything else is the records not reached. */
const AddRefused = S.Union([...AddMember.Command.rejects]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/**
 * The refusals the access model answers a change of role or a removal with (the two declare the same); anything else
 * is the records not reached.
 */
const MemberActRefused = S.Union([...ChangeRole.Command.rejects]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

type AccessMemberClient = ClientOf<typeof AccessMemberApi>
type MemberActError = Effect.Error<ReturnType<AccessMemberClient["ChangeRole" | "RemoveMember"]>>

/**
 * A change of role or a removal on the access model's member Api, sent as the person making the request: its declared
 * refusals come back typed, anything else is the records not reached. Answers where the model committed it.
 */
const memberActSent = Effect.fnUntraced(function* (act: {
  readonly models: ModelsShape
  readonly step: string
  readonly send: (sent: {
    readonly member: AccessMemberClient
    readonly headers: Headers.Headers
  }) => Effect.Effect<{ readonly commits: Query.AtLeastInput }, MemberActError, Scope.Scope>
}): Effect.fn.Return<Query.AtLeastInput, ChangeRole.Refusal | StorageUnavailable, Scope.Scope> {
  const headers = yield* carriedNow
  const member = yield* act.models.accessMember
  const receipt = yield* act
    .send({ member, headers })
    .pipe(Effect.catchIf(MemberActRefused.is, Effect.fail, workerFailed({ step: act.step, during: "Write" })))
  return receipt.commits
})

/**
 * Sends an organization's people acts to the access model as the person making the request, once the model holds the
 * organization as founded: whether it does from `OrganizationRecord` on the server Api, the add on the server Api,
 * the change of a role, the removal and the people on the member Api, each carrying the request's session cookie and
 * page member header, so the model judges the sender itself. A refusal the model declares comes back typed; anything
 * else (a model that cannot be reached, a session the model refuses) is `StorageUnavailable`, as a records store that
 * cannot be reached is today. Each act answers where the model committed it, signed, so the people read waits for
 * those commits (`atLeast`), as the catalog's import commands do.
 *
 * **Details**
 *
 * decision: 2026-12-16-an-organizations-people-writes-move-to-the-model-at-its-founding
 *
 * @category layers
 */
export const MemberCommandsOverAccess = Layer.effect(
  MemberCommands,
  Effect.gen(function* () {
    const models = yield* Models
    const founded: MemberCommandsShape["founded"] = Effect.fn("MemberCommands.founded")(function* (
      organization
    ): Effect.fn.Return<boolean, StorageUnavailable, Scope.Scope> {
      const headers = yield* carriedNow
      const server = yield* models.accessServer
      const record = yield* server.OrganizationRecord.get(organization, { headers }).pipe(
        Effect.catch(workerFailed({ step: "MemberCommands.founded", during: "Read" }))
      )
      return O.exists(O.fromNullOr(record), OrganizationState.guards.Founded)
    }, Effect.scoped)
    const add: MemberCommandsShape["add"] = Effect.fn("MemberCommands.add")(function* ({
      command,
      commandId
    }): Effect.fn.Return<Query.AtLeastInput, AddMember.Refusal | StorageUnavailable, Scope.Scope> {
      const headers = yield* carriedNow
      const server = yield* models.accessServer
      const receipt = yield* server
        .AddMember(command, { headers, ...R.getSomes({ commandId: O.fromUndefinedOr(commandId) }) })
        .pipe(Effect.catchIf(AddRefused.is, Effect.fail, workerFailed({ step: "MemberCommands.add", during: "Write" })))
      return receipt.commits
    }, Effect.scoped)
    const changeRole: MemberCommandsShape["changeRole"] = Effect.fn("MemberCommands.changeRole")(function* ({
      command,
      commandId
    }): Effect.fn.Return<Query.AtLeastInput, ChangeRole.Refusal | StorageUnavailable, Scope.Scope> {
      return yield* memberActSent({
        models,
        step: "MemberCommands.changeRole",
        send: ({ member, headers }) =>
          member.ChangeRole(command, { headers, ...R.getSomes({ commandId: O.fromUndefinedOr(commandId) }) })
      })
    }, Effect.scoped)
    const remove: MemberCommandsShape["remove"] = Effect.fn("MemberCommands.remove")(function* ({
      command,
      commandId
    }): Effect.fn.Return<Query.AtLeastInput, RemoveMember.Refusal | StorageUnavailable, Scope.Scope> {
      return yield* memberActSent({
        models,
        step: "MemberCommands.remove",
        send: ({ member, headers }) =>
          member.RemoveMember(command, { headers, ...R.getSomes({ commandId: O.fromUndefinedOr(commandId) }) })
      })
    }, Effect.scoped)
    const people: MemberCommandsShape["people"] = Effect.fn("MemberCommands.people")(function* (
      atLeast
    ): Effect.fn.Return<ReadonlyArray<Person>, ConsistencyTimeout | StorageUnavailable, Scope.Scope> {
      const headers = yield* carriedNow
      const member = yield* models.accessMember
      return yield* member
        .People({}, { atLeast, headers })
        .pipe(
          Effect.catchIf(
            isConsistencyTimeout,
            Effect.fail,
            workerFailed({ step: "MemberCommands.people", during: "Read" })
          )
        )
    }, Effect.scoped)
    return MemberCommands.of({ founded, add, changeRole, remove, people })
  })
)

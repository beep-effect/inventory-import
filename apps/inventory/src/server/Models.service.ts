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
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as RpcClientError from "effect/rpc/RpcClientError"
import type * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import type { Platform } from "@alchemy.run/domain"
import type { ApiServer, ClientOf } from "@alchemy.run/domain/Api"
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
import { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { ViewReaderShape } from "@inventory/catalog-domain/Assistant/ViewReader.port"
import { ViewReader } from "@inventory/catalog-domain/Assistant/ViewReader.port"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { prepareConfirm, pressPicture, waitForDraftRows } from "@inventory/catalog-domain/Confirm/ConfirmPress.rules"
import { ConfirmStillSaving } from "@inventory/catalog-domain/Confirm/ConfirmStillSaving.rejection"
import { CutOffConfirms } from "@inventory/catalog-domain/Confirm/CutOffConfirms.port"
import { anotherStillWrites } from "@inventory/catalog-domain/Confirm/StillWriting.rules"
import { ConfirmHeld } from "@inventory/catalog-domain/Confirm/values/ConfirmHeld.value"
import { ConfirmReplacement } from "@inventory/catalog-domain/Confirm/values/ConfirmReplacement.value"
import type { CutOffConfirm } from "@inventory/catalog-domain/Confirm/values/CutOffConfirm.value"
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
import type { ImportMailer } from "@inventory/catalog-domain/Import/ImportMailer.external"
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
import { ConfirmTaken } from "@inventory/catalog-domain/Import/values/ConfirmTaken.value"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { LineKept } from "@inventory/catalog-domain/Import/values/LineKept.value"
import { TakeBackHeld } from "@inventory/catalog-domain/Import/values/TakeBackHeld.value"
import { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import { ItemOrigins } from "@inventory/catalog-domain/Item/ItemOrigins.port"
import type { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { takeBackSeeded as removeSeeded } from "@inventory/catalog-domain/Item/TakeBackSeeded.handler"
import { VersionedItems } from "@inventory/catalog-domain/Item/VersionedItems.port"
import * as RemoveItem from "@inventory/catalog-domain/Item/commands/RemoveItem.command"
import type { ItemInstance } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import type { SeededTakeBack } from "@inventory/catalog-domain/Item/values/SeededTakeBack.value"
import { SeededRemoval, nothingTakenBack } from "@inventory/catalog-domain/Item/values/SeededTakeBack.value"
import type { VersionedItem } from "@inventory/catalog-domain/Item/values/VersionedItem.value"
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
import { ViewReaderOpenRouter, hostedReader, remoteReader } from "@inventory/catalog-host/ViewReader"
import { AccessReason, Forbidden, NotSignedIn } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import { MemberId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { Member } from "@inventory/kernel/Member"
import { DepartureRequest } from "@inventory/kernel/OrganizationRecords"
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
  catalogMcpRequest,
  depart,
  departureOn,
  departurePath,
  historyPath,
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
 * @see {@link ModelsUnreachable.Encoded} for the `_tag` and `cause` fields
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
   * @see {@link ModelsUnreachable} for the schema that checks the `_tag` and `cause` fields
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
  /** The real binding alone can reach the private Git host. */
  readonly history?: (
    request: HttpServerRequest.HttpServerRequest
  ) => Effect.Effect<HttpServerResponse.HttpServerResponse>
  /** The view call on the host of the catalog, using the site's provider when hosted in memory. */
  readonly assistant: (reader: ViewReaderShape) => ViewReaderShape["read"]
  /** The usage model's server Api, for one call: built in the caller's scope and gone with it. */
  readonly usageServer: Effect.Effect<UsageServerClient, never, Scope.Scope>
  /** The catalog's server command client and member query client, scoped to a request. */
  readonly catalogServer: Effect.Effect<ClientOf<typeof CatalogServerApi>, never, Scope.Scope>
  readonly catalogMember: Effect.Effect<ClientOf<typeof CatalogMemberApi>, never, Scope.Scope>
  /** Stateless read tools for the member the site's OAuth grant check identified. */
  readonly catalogMcp: (call: {
    readonly web: Request
    readonly member: Member
  }) => Effect.Effect<HttpServerResponse.HttpServerResponse>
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
  readonly removeOrganization: (input: {
    readonly request: DepartureRequest
    readonly headers: Headers.Headers
  }) => Effect.Effect<HttpServerResponse.HttpServerResponse>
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
  readonly departure?: Effect.Success<ReturnType<typeof departureOn>>
  readonly platform: Layer.Layer<A | Platform, E, R>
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
    | Context.Service.Identifier<typeof ImportMailer>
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
        const knowledgeMember: ModelsShape["knowledgeMember"] = KnowledgeMember.clientHttp(
          `${bound}${HostedModel.memberPath("knowledge")}`
        ).pipe(Effect.provideService(HttpClient.HttpClient, http))
        const found: ModelsShape["found"] = foundOver({
          issuer: O.fromUndefinedOr(binding.siteIssuer),
          admin: AccessAdminApi.clientHttp(`${bound}${accessAdminPath}`).pipe(
            Effect.provideService(HttpClient.HttpClient, http)
          )
        })
        const answered = answeredOver(binding)
        const removeOrganization: ModelsShape["removeOrganization"] = Effect.fn("Models.removeOrganization")(
          function* ({ request, headers }): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
            const body = yield* DepartureRequest.encodeJsonEffect(request).pipe(
              Effect.catch(() =>
                Effect.die(Invariant.make({ message: "The validated organization removal request did not encode" }))
              )
            )
            const credentials = operatorCredentials({ headers, issuer: O.fromUndefinedOr(binding.siteIssuer) })
            return yield* answered(
              new Request(`${bound}${departurePath}`, {
                method: "POST",
                body,
                headers: { ...credentials, "content-type": "application/json" }
              })
            )
          }
        )
        const history: ModelsShape["history"] = (request) =>
          O.match(HttpServerRequest.toURL(request), {
            onNone: () => Effect.succeed(HttpServerResponse.empty({ status: 404 })),
            onSome: ({ search }) =>
              answered(new Request(bound + historyPath + search, { headers: carriedOf(request.headers) }))
          })
        const catalogMcp: ModelsShape["catalogMcp"] = (call) => answered(catalogMcpRequest(call))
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
        const assistant: ModelsShape["assistant"] = () => remoteReader({ http, origin: bound, headers: carriedNow })
        return Models.of({
          history,
          assistant,
          usageServer,
          catalogServer,
          catalogMember,
          catalogMcp,
          member,
          accessServer,
          accessMember,
          knowledgeServer,
          knowledgeMember,
          removeOrganization,
          found
        })
      })
    ).pipe(Layer.provide([SessionSaidPerCall, FetchHttpClient.layer]))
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
      ...R.getSomes({ departure: O.fromUndefinedOr(host.departure) }),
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
        const removeOrganization: ModelsShape["removeOrganization"] = ({ request, headers }) =>
          depart({ request, headers: operatorCredentials({ headers, issuer: O.none() }), models: hosted })
        const catalogMcp: ModelsShape["catalogMcp"] = (call) =>
          answeredInMemory({
            serve: hosted.catalogMcp,
            request: HttpServerRequest.fromWeb(catalogMcpRequest(call)),
            step: "Models.catalogMcp"
          })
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
        const knowledgeMember: ModelsShape["knowledgeMember"] = KnowledgeMember.clientInProcess.pipe(
          Effect.provideContext(hosted.knowledge)
        )
        const found: ModelsShape["found"] = foundOver({
          issuer: O.none(),
          admin: AccessAdminApi.clientInProcess.pipe(Effect.provideContext(hosted.access))
        })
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
        const assistant: ModelsShape["assistant"] = (reader) => hostedReader({ reader, toolkit: hosted.assistant })
        return Models.of({
          assistant,
          usageServer,
          catalogServer,
          catalogMember,
          catalogMcp,
          member,
          accessServer,
          accessMember,
          knowledgeServer,
          knowledgeMember,
          removeOrganization,
          found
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
  const models = Layer.unwrap(
    departureOn({ trial: () => O.none(), history: O.none() }).pipe(
      Effect.map((departure) => Models.inMemoryOn({ platform: made.layer, catalogStores: CatalogStoresD1, departure }))
    )
  )
  return { models, settled }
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

// A transport cause can include the request and an RPC defect can include the entire command.
// Only report known failure descriptions, even when the driver's message starts with one of them.
const transportDetail = (cause: unknown) => {
  if (!(cause instanceof Error)) return "The binding did not answer"
  if (Str.startsWith("Cannot perform I/O on behalf of a different request")(cause.message)) {
    return "The Worker rejected I/O from another request"
  }
  if (Str.startsWith("Network connection lost")(cause.message)) return "The binding lost its connection"
  return "The binding did not answer"
}

const protocolDetail = (message: string) => {
  if (message === "Received empty HTTP response from RPC server") return "The RPC response was empty"
  if (message === "HTTP response ended before RPC request completed") return "The RPC response ended early"
  if (message === "Error decoding HTTP response") return "The RPC response could not be decoded"
  return "The RPC response was invalid"
}

const isRpcFailure = S.is(RpcClientError.RpcClientError)
const isHttpFailure = S.is(HttpClientError.HttpClientErrorSchema)
const isProtocolDefect = S.is(RpcClientError.RpcClientDefect)

const workerDiagnostic = (failure: unknown) => {
  if (NotSignedIn.is(failure)) return { type: failure._tag, detail: "The model refused the session" }
  if (!isRpcFailure(failure)) {
    return { type: failure instanceof Error ? "Error" : "Unknown", detail: "The model operation failed" }
  }
  const { reason } = failure
  if (isHttpFailure(reason)) {
    const detail =
      reason.cause instanceof HttpClientError.TransportError
        ? transportDetail(reason.cause.cause)
        : "The HTTP exchange failed"
    return { type: reason.kind, detail }
  }
  if (isProtocolDefect(reason)) {
    return { type: reason._tag, detail: protocolDetail(reason.message) }
  }
  return { type: failure._tag, detail: "The RPC client failed" }
}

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
  (failure: unknown): Effect.Effect<never, StorageUnavailable> => {
    if (StorageUnavailable.is(failure)) return Effect.fail(failure)
    const diagnostic = workerDiagnostic(failure)
    return Effect.logWarning(`The catalog model's Worker failed. ${diagnostic.detail}`).pipe(
      Effect.annotateLogs({ "app.step": step, "error.type": diagnostic.type }),
      Effect.andThen(Effect.fail(StorageUnavailable.make({ during })))
    )
  }

/** The refusals the access model answers a founding with, read by their tag; anything else is a defect of the call. */
const FoundingRefused = S.Union([...FoundOrganization.Command.rejects]).pipe(
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({ is: S.is(schema) }))
)

// The site, never the caller, supplies the bearer issuer.
const operatorCredentials = ({
  headers,
  issuer
}: {
  readonly headers: Headers.Headers
  readonly issuer: O.Option<string>
}) =>
  O.match(Headers.get(headers, "authorization"), {
    onNone: () => carriedOf(headers),
    onSome: (authorization) => Headers.fromInput({ authorization, ...R.getSomes({ [foundingIssuerHeader]: issuer }) })
  })

/**
 * `found` over the access model's admin Api, however this Worker reaches it: the founding sent with only the headers
 * a model call carries, its declared refusals typed, anything else the records not reached.
 */
const foundOver = ({
  admin,
  issuer
}: {
  readonly issuer: O.Option<string>
  readonly admin: Effect.Effect<ClientOf<typeof AccessAdminApi>, never, Scope.Scope>
}): ModelsShape["found"] =>
  Effect.fn("Models.found")(function* ({
    commandId,
    command,
    headers
  }): Effect.fn.Return<void, FoundOrganization.Refusal | StorageUnavailable, Scope.Scope> {
    const client = yield* admin
    // Never copy a caller-supplied issuer or identity. Only the admin RPC carries the bearer.
    const credentials = operatorCredentials({ headers, issuer })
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
const RemoveRefusal = S.Union([
  HasItemsInForce,
  ImportNotFound,
  NotOpen,
  NotPermitted,
  ReviewMovedOn,
  StillBeingTakenBack
]).pipe(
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
    const versionedItems = yield* VersionedItems
    const heldItems = yield* HeldItems
    const itemOrigins = yield* ItemOrigins
    const cutOffs = yield* CutOffConfirms
    const sessions = yield* SessionLookup

    // The items the review compares the rows against, as stored now, with their ids, revisions and versions.
    const storedFor: {
      (
        organizationId: Member["organizationId"]
      ): (importId: ImportId) => Effect.Effect<ReadonlyArray<VersionedItem>, StorageUnavailable>
      (
        importId: ImportId,
        organizationId: Member["organizationId"]
      ): Effect.Effect<ReadonlyArray<VersionedItem>, StorageUnavailable>
    } = dual(
      2,
      (
        importId: ImportId,
        organizationId: Member["organizationId"]
      ): Effect.Effect<ReadonlyArray<VersionedItem>, StorageUnavailable> =>
        Effect.flatMap(drafts.compared({ importId }), (compared) =>
          versionedItems.among({ organizationId, keys: A.dedupe(A.map(compared.storedItems, skuKey)) })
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

    // The import's state as the model's view holds it, read as the person whose request asks. An import the model has
    // no record of (staged before it), or that the person cannot read, answers none with nothing logged, since every
    // read of such an import asks; any other failed read is logged and fails, to be tried again.
    const readState = Effect.fnUntraced(function* ({
      importId,
      headers,
      step
    }: {
      readonly importId: ImportId
      readonly headers: Headers.Headers
      readonly step: string
    }): Effect.fn.Return<O.Option<ImportState.State>, StorageUnavailable, Scope.Scope> {
      const member = yield* models.catalogMember
      return yield* member.ImportStatus.get(importId, { headers, atLeast: [] }).pipe(
        Effect.map(O.fromNullOr),
        Effect.catchIf(NotFoundOrNotPermitted.is, () => Effect.succeedNone, workerFailed({ step, during: "Read" })),
        Effect.annotateLogs("import.id", importId)
      )
    })

    // Whether another import the model holds is still writing one of `items`: a confirm that would create or
    // replace one is refused until it is written. An import the person cannot read is not one this confirm waits for.
    // decision: 2026-12-15-a-confirm-waits-for-the-items-still-being-written
    // decision: 2026-12-26-a-confirm-waits-for-new-items-still-being-written-too
    const stillWriting = Effect.fnUntraced(function* ({
      importId,
      organizationId,
      items,
      headers
    }: {
      readonly importId: ImportId
      readonly organizationId: Member["organizationId"]
      readonly items: ReadonlyArray<ItemInstance>
      readonly headers: Headers.Headers
    }): Effect.fn.Return<boolean, StorageUnavailable, Scope.Scope> {
      return yield* anotherStillWrites({
        importId,
        organizationId,
        items,
        readState: (other) => readState({ importId: other, headers, step: "ImportCommands.stillWriting" })
      }).pipe(Effect.provideService(ConfirmPlanStore, plans), Effect.provideService(ItemOrigins, itemOrigins))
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
        // A picture that could not be read names no press. An import the model has no record of still reads as one.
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
    }): Effect.fn.Return<ConfirmTaken, ConfirmRefused | StorageUnavailable, Scope.Scope> {
      const headers = yield* carriedNow
      const server = yield* models.catalogServer
      const { command, replacements } = yield* prepareConfirm({
        importId,
        organizationId: actor.organizationId,
        commandId,
        seen,
        shown,
        readLastChange: lastChange({ importId, headers }),
        readStoredItems: storedFor(importId, actor.organizationId),
        readWriting: (items) => stillWriting({ importId, organizationId: actor.organizationId, items, headers }),
        readAuthor: (memberId) =>
          Effect.map(
            sessions.memberNow({ id: MemberId.make(memberId), organizationId: actor.organizationId }),
            O.map((member) => member.name)
          )
      }).pipe(Effect.provideService(DraftStore, drafts), Effect.provideService(ConfirmPlanStore, plans))
      yield* namesFlow(commandId)
      const taken = (line: LineKept): ConfirmTaken =>
        ConfirmTaken.make({
          line,
          replacements: A.map(replacements, ({ row, itemId, revision }) =>
            ConfirmReplacement.make({ row, itemId, revision })
          )
        })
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
        Effect.as(taken(LineKept.Enum.ByTheModel)),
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
            if (O.contains(standing, commandId)) return Effect.succeed(taken(LineKept.Enum.ByTheModel))
            if (O.isNone(standing)) return Effect.fail(refused)
            // Let through over a press whose write failed: the model still holds that press's confirm and keeps no
            // line for this one, so D1's write keeps it. The model answered before it compared the plan with what the
            // person was shown, so that is asked here: an item edited since that press is shown again, not overwritten.
            // decision: 2026-12-10-an-activity-line-is-tied-to-its-press
            // decision: 2026-12-01-confirm-asks-again-when-an-item-it-would-replace-changed-since-the-preview
            return Effect.flatMap(
              imports.confirmFailed({ confirm: standing.value, organizationId: actor.organizationId }),
              Effect.fnUntraced(function* (
                failedBefore: boolean
              ): Effect.fn.Return<ConfirmTaken, NotOpen | NotWhatWasShown> {
                if (!failedBefore) return yield* refused
                if (command.plan !== command.shown) return yield* NotWhatWasShown.make({})
                return taken(LineKept.Enum.WithTheWrite)
              })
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

    const heldTakenBack: ImportCommandsShape["heldTakenBack"] = Effect.fn("ImportCommands.heldTakenBack")(function* ({
      importId
    }): Effect.fn.Return<TakeBackHeld, StorageUnavailable, Scope.Scope> {
      const headers = yield* carriedNow
      // A failed read is in the log, and fails here: it is never taken for a model that holds no take-back.
      const held = yield* readState({ importId, headers, step: "ImportCommands.heldTakenBack" })
      return held.pipe(
        O.filter(ImportState.isAnyOf(["Open", "Imported", "TakenBack"])),
        O.match({
          onNone: () => TakeBackHeld.Enum.NoRecord,
          onSome: (state) => {
            if (!ImportState.guards.TakenBack(state)) return TakeBackHeld.Enum.NotHeld
            return ImportState.itemsBeingTakenBack(state) ? TakeBackHeld.Enum.Walking : TakeBackHeld.Enum.Walked
          }
        })
      )
    }, Effect.scoped)

    // The cut-off confirm with the plan the model took. The plan is kept while its import is, so one that is missing, or
    // that cannot be read, is said in the log and the confirm stays as one being written: the import still opens.
    const withItsPlan = Effect.fnUntraced(function* (
      cutOff: CutOffConfirm
    ): Effect.fn.Return<ConfirmHeld, StorageUnavailable> {
      const staged = yield* plans
        .get({ organizationId: cutOff.organizationId, commandId: cutOff.confirm })
        .pipe(Effect.catchDefect(() => Effect.succeedNone))
      if (O.isSome(staged)) return ConfirmHeld.cases.CutOff.make({ cutOff, staged: staged.value })
      yield* Effect.logError("A cut-off confirm has no staged plan that can be read to finish it from").pipe(
        Effect.annotateLogs({ "import.id": cutOff.importId, "domain.correlation_id": cutOff.confirm })
      )
      return ConfirmHeld.cases.Writing.make({})
    })

    const heldConfirm: ImportCommandsShape["heldConfirm"] = Effect.fn("ImportCommands.heldConfirm")(function* (
      asked
    ): Effect.fn.Return<ConfirmHeld, StorageUnavailable, Scope.Scope> {
      // Asked together, as every read of an open import asks both. The model's record of the confirm answers whenever it
      // is there: a press stops counting as waiting once its plan has been kept for a day, finished or not. The waiting
      // presses only decide whether the model's own state has to be read.
      const { cutOff, waiting } = yield* Effect.all(
        { cutOff: cutOffs.ofImport(asked), waiting: cutOffs.waiting(asked) },
        { concurrency: "unbounded" }
      )
      if (O.isSome(cutOff)) return yield* withItsPlan(cutOff.value)
      if (A.isReadonlyArrayEmpty(waiting)) return ConfirmHeld.cases.NotHeld.make({})
      const headers = yield* carriedNow
      // The model may have refused the press, which leaves its plan staged: only its own state says a confirm stands.
      // Where that read fails, nobody knows whether it does, and the request fails, to be tried again.
      const held = yield* readState({ importId: asked.importId, headers, step: "ImportCommands.heldConfirm" })
      const standing = held.pipe(
        O.filter(ImportState.guards.Imported),
        O.flatMap((state) => state.confirmedPlan)
      )
      return O.exists(standing, (press) => A.some(waiting, (one) => one === press))
        ? ConfirmHeld.cases.Writing.make({})
        : ConfirmHeld.cases.NotHeld.make({})
    }, Effect.scoped)

    const reopen: ImportCommandsShape["reopen"] = Effect.fn("ImportCommands.reopen")(function* ({
      importId,
      commandId
    }): Effect.fn.Return<void, ReopenRefused | StorageUnavailable, Scope.Scope> {
      const headers = yield* carriedNow
      const member = yield* models.catalogMember
      const seen = yield* lastChange({ importId, headers })
      yield* namesFlow(commandId)
      const receipt = yield* member.ReopenImport({ importId, seen }, { commandId, headers }).pipe(
        Effect.catchIf(ReopenRefusal.is, Effect.fail, workerFailed({ step: "ImportCommands.reopen", during: "Write" })),
        // A racing reopen may have committed after we read seen. Wait for its own change before allowing
        // the handler to repair an older reopen. A timeout fails this request without touching the draft.
        Effect.tapErrorTag("NotClosed", () =>
          waitForDraftRows({
            // A model that just refused NotClosed held this import. A disappearing record cannot use
            // the fallback for an import staged before the model.
            readLastChange: lastChange({ importId, headers }).pipe(
              Effect.catchTag("ImportNotFound", () => Effect.fail(ConfirmStillSaving.make({})))
            ),
            readPlace: Effect.map(drafts.read(importId), (read) => read.place.change)
          })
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
      heldConfirm,
      reopen,
      remove
    })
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

/**
 * The site checks availability before taking the allowance. Reads run where the member API is hosted.
 *
 * @category layers
 */
export const HostedViewReader = Layer.effect(
  ViewReader,
  Effect.gen(function* () {
    const models = yield* Models
    const reader = yield* ViewReader
    const status: ViewReaderShape["status"] = reader.status
    const read: ViewReaderShape["read"] = models.assistant(reader)
    return ViewReader.of({ status, read })
  })
).pipe(Layer.provide(ViewReaderOpenRouter))

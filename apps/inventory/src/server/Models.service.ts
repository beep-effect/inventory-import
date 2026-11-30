/**
 * THE MODELS, FROM THE SITE'S WORKER. The site reaches the app's models two ways, and only these: a member's page
 * through the forwarding route (`Model.route.ts`), to the member Api alone, and the site's own code (the allowance's
 * gateway below) to the server Api. Where they run is chosen once, in worker.main.ts: under `bun run dev:alchemy` and
 * deployed, in the model's Worker over the service binding the stack declares (`MODEL`); under `bun run dev` (Vite,
 * one Worker), in memory inside this Worker, on the model Worker's own composition (`modelsOn`) with `Domain.InMemory`
 * in place of Durable Objects ("Keep Vite; dev:alchemy beside it", Benjamin, 2026-11-26). Both answer the same calls
 * the same way: the harness test beside the stack test holds that (tests-13).
 *
 * The one thing not to break: a call carries the person, never a name. The site hands on the session cookie and the
 * page's member header of the request it is answering (`carried`), and the model reads the session itself ("Forward the
 * cookie", the same day); nothing here says who acts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import * as Domain from "@alchemy.run/domain"
import type { ApiServer, ClientOf } from "@alchemy.run/domain/Api"

import * as Span from "@beep/observability/Span"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import type { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import { ImportNotFound, NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import type { StageUploadShape } from "@inventory/catalog-domain/Import/StageUpload.port"
import { StageUpload } from "@inventory/catalog-domain/Import/StageUpload.port"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import type { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { CatalogStoresD1 } from "@inventory/model-app/CatalogHost"
import type { HostedModel } from "@inventory/model-app/HostedModel"
import { memberPathOf, serverPathOf } from "@inventory/model-app/HostedModel"
import { HostedModels, modelsOn } from "@inventory/model-app/Models"
import type { ModelAllowanceGatewayShape } from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import { ModelAllowanceGateway, usedUpSentence } from "@inventory/usage-contract/Allowance/ModelAllowance.port"
import { AllowanceAnswer, taken, usedUp } from "@inventory/usage-contract/Allowance/values/AllowanceAnswer.value"
import type { ModelCallPurpose } from "@inventory/usage-contract/Allowance/values/ModelCallPurpose.value"
import type { Session } from "@inventory/usage-domain/Actor/Session.middleware"
import { SessionSaidPerCall } from "@inventory/usage-domain/Actor/Session.middleware"
import { UsageServerApi } from "@inventory/usage-domain/Usage.api"
import { UsageMemberApi } from "@inventory/usage-domain/UsageMember.api"

/** The client of the usage model's server Api (`TakeCall`), which only the site's own code holds. */
export type UsageServerClient = ClientOf<typeof UsageServerApi>

/**
 * Where a page reaches the models on the site's own origin: `/api/model/<model>/member` (`/api/model/usage/member`),
 * and a live read's address under it. Past this prefix, a path is the model Worker's own (`memberPathOf`).
 */
export const modelRoutePrefix = "/api/model"

/** The address the binding is reached at: a Worker's binding takes any host, and the path chooses the Api. */
const bound = "http://model"

/**
 * The headers of the request being answered that a call to a model carries: the session cookie, which names the
 * member, and the page's member header, which can only refuse (`SessionLookup`). Nothing else of the browser's request
 * reaches the model's Worker on the site's own calls.
 */
export const carried = A.make("cookie", pageMemberHeader)

/** `headers` with only what a model call carries. */
const carriedOf = (headers: Headers.Headers): Headers.Headers =>
  Headers.fromInput(
    R.fromEntries(
      A.getSomes(A.map(carried, (name) => O.map(Headers.get(headers, name), (value) => [name, value] as const)))
    )
  )

/**
 * The service binding as the site's Worker holds it: a request in, a response out, as the platform's `fetch`.
 * Cloudflare's `Fetcher` is one; it is named by shape here, so code that is not the Worker's (the tests) compiles
 * without the Workers' types.
 */
export interface ModelBinding {
  readonly fetch: typeof globalThis.fetch
}

/**
 * A request for a hosted model's member Api: which model its address named, the request as it came, and the page's
 * member header the route sets, if any.
 */
export interface MemberCall {
  readonly model: HostedModel
  readonly request: HttpServerRequest.HttpServerRequest
  readonly pageMember: O.Option<string>
}

/** The model's Worker did not answer over the binding: a fault of the platform, said as a 502. */
export class ModelsUnreachable extends S.TaggedError<ModelsUnreachable, { readonly brand: unique symbol }>()(
  "ModelsUnreachable",
  // Server-side only: logged, never in a response, so its stack is kept.
  { cause: S.Defect({ includeStack: true }) }
) {}

/** The encoded form of `ModelsUnreachable`. */
export declare namespace ModelsUnreachable {
  export interface Encoded {
    readonly _tag: "ModelsUnreachable"
    readonly cause: S.Json
  }
}

/** The members provided by `Models`. */
export interface ModelsShape {
  /** The usage model's server Api, for one call: built in the caller's scope and gone with it. */
  readonly usageServer: Effect.Effect<UsageServerClient, never, Scope.Scope>
  /** The catalog's server command client and member query client, scoped to a request. */
  readonly catalogServer: Effect.Effect<ClientOf<typeof CatalogServerApi>, never, Scope.Scope>
  readonly catalogMember: Effect.Effect<ClientOf<typeof CatalogMemberApi>, never, Scope.Scope>
  /**
   * A page's call (a POST) or live read (a WebSocket upgrade) to the member Api of the model it names, as it came,
   * with the member header `pageMember` when the route set one: answered by the Api itself, its refusals typed in
   * the answer. A 101 comes back with its socket, and the copy the API's security headers are set on keeps it (seen
   * under `alchemy dev` by the harness test beside the stack test).
   */
  readonly member: (call: MemberCall) => Effect.Effect<HttpServerResponse.HttpServerResponse>
}

/**
 * The app's models as the site's Worker reaches them: the server Api's client, built for one call (in a Worker, a
 * client's connection may not outlive the request it was made in), and a member's request handed to the member Api,
 * the only one a page reaches. The two places they run are its two Layers: `overBinding` and `inMemory`.
 */
export class Models extends Context.Service<Models, ModelsShape>()("@inventory/app/server/Models.service/Models") {
  /**
   * Over the service binding to the model's Worker (`MODEL`, declared in `packages/infra/src/Inventory.stack.ts`):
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
          `${bound}${serverPathOf("usage")}`
        ).pipe(Effect.provideService(HttpClient.HttpClient, http), Effect.provideContext(perCall))
        const catalogServer: ModelsShape["catalogServer"] = CatalogServerApi.clientHttp(
          `${bound}${serverPathOf("catalog")}`
        ).pipe(Effect.provideService(HttpClient.HttpClient, http))
        const catalogMember: ModelsShape["catalogMember"] = CatalogMemberApi.clientHttp(
          `${bound}${memberPathOf("catalog")}`
        ).pipe(Effect.provideService(HttpClient.HttpClient, http))
        const member: ModelsShape["member"] = Effect.fnUntraced(function* ({
          model,
          request,
          pageMember
        }): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never> {
          const source = yield* HttpServerRequest.toWeb(request).pipe(Effect.orDie)
          // The path past the route's prefix is the model Worker's own: `/usage/member`, or `/usage/member/<id>` for a
          // live read.
          const path = O.match(HttpServerRequest.toURL(request), {
            onNone: () => memberPathOf(model),
            onSome: (at) => `${Str.slice(modelRoutePrefix.length)(at.pathname)}${at.search}`
          })
          const forwarded = new Request(`${bound}${path}`, source)
          if (O.isSome(pageMember)) forwarded.headers.set(pageMemberHeader, pageMember.value)
          return yield* Effect.tryPromise({
            try: () => binding.fetch(forwarded),
            catch: (cause) => ModelsUnreachable.make({ cause })
          }).pipe(
            Effect.map((response) => HttpServerResponse.raw(response, { status: response.status })),
            // Said as the gateway's 502, with no word about the model.
            Effect.catchTag("ModelsUnreachable", (unreachable) =>
              Effect.as(
                Effect.logError("The model's Worker did not answer over the binding", unreachable.cause),
                HttpServerResponse.empty({ status: 502 })
              )
            )
          )
        })
        return Models.of({ usageServer, catalogServer, catalogMember, member })
      })
    ).pipe(Layer.provide(SessionSaidPerCall), Layer.provide(FetchHttpClient.layer))
  }

  /**
   * In this Worker's memory, on a memory host `platform` and the catalog's `catalogStores`: the model Worker's own
   * composition (`modelsOn`), behind the model Worker's own sessions over the one session lookup this Worker already
   * holds, so a call is
   * judged here as it is there. Built once for the Worker's life, so the day's count lasts until the dev server
   * restarts. A live read does not work here: the memory host answers an upgrade with the runtime's own WebSocket
   * pair, which a request Effect's web adapter does not give it; no screen reads one at move 2.
   */
  static readonly inMemoryOn = <A, E, R, E2, R2>(host: {
    readonly platform: Layer.Layer<A, E, R>
    readonly catalogStores: Layer.Layer<DraftStore | ItemRowStore, E2, R2>
  }) =>
    Layer.effect(
      Models,
      Effect.gen(function* () {
        const lookup = yield* SessionLookup
        const perCall = yield* Effect.context<RpcMiddleware.ForClient<Session>>()
        const built = yield* Layer.build(
          modelsOn({
            platform: host.platform,
            sessions: Layer.sync(SessionLookup, () => {
              const verdictOf: SessionLookupShape["verdictOf"] = lookup.verdictOf
              const memberNow: SessionLookupShape["memberNow"] = lookup.memberNow
              return SessionLookup.of({ verdictOf, memberNow })
            }),
            catalogStores: host.catalogStores
          })
        )
        const hosted = Context.get(built, HostedModels)
        // Each hosted model's member Api, by the name its address carries, resolved in that model's own context.
        const members: { readonly [model in HostedModel]: ApiServer } = {
          usage: yield* Effect.provideContext(UsageMemberApi, hosted.usage),
          catalog: yield* Effect.provideContext(CatalogMemberApi, hosted.catalog)
        }
        const usageServer: ModelsShape["usageServer"] = UsageServerApi.clientInProcess.pipe(
          Effect.provideContext(hosted.usage),
          Effect.provideContext(perCall)
        )
        const catalogServer: ModelsShape["catalogServer"] = CatalogServerApi.clientInProcess.pipe(
          Effect.provideContext(hosted.catalog)
        )
        const catalogMember: ModelsShape["catalogMember"] = CatalogMemberApi.clientInProcess.pipe(
          Effect.provideContext(hosted.catalog)
        )
        const member: ModelsShape["member"] = Effect.fnUntraced(function* ({
          model,
          request,
          pageMember
        }): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never> {
          const named = O.match(pageMember, {
            onNone: () => request,
            onSome: (key) => request.modify({ headers: Headers.set(request.headers, pageMemberHeader, key) })
          })
          return yield* members[model].fetch.pipe(
            Effect.provideService(HttpServerRequest.HttpServerRequest, named),
            Effect.scoped,
            Effect.orElseSucceed(() => HttpServerResponse.empty({ status: 400 }))
          )
        })
        return Models.of({ usageServer, catalogServer, catalogMember, member })
      })
    ).pipe(Layer.provide(SessionSaidPerCall))

  /**
   * In this Worker's memory on `Domain.InMemory`, which stamps commands with the wall clock: `bun run dev`. The
   * catalog's projections and queries write and read its two stores on this Worker's own D1 database, the one the
   * model's Worker is bound to when it runs.
   */
  static readonly inMemory = Models.inMemoryOn({ platform: Domain.InMemory, catalogStores: CatalogStoresD1 })
}

/**
 * The gateway every model call is taken through, at the hosted half of move 2: a `TakeCall` for the actor's
 * organization, sent to the usage model's server Api as the person whose request this is (the cookie and the page's
 * member header it came with). Accepted is `taken`; `DayUsedUp` is `usedUp` with the sentence a person reads
 * (`usedUpSentence`, "... They come back at midnight UTC."). Any other refusal cannot be reached from the three askers
 * (each runs for a signed-in member of the organization it names, and a viewer asks only to view) and is a defect, as
 * is a model Worker that cannot be reached or answers with a fault: none of the askers answers by its rules then, and
 * the request it answers ends as a 500, as it did when the count on D1 failed (whether they should is Benjamin's,
 * with the words they would say). Sent with the default consistency, so a take never waits on a view.
 */
export const ModelAllowanceOverUsage = Layer.effect(
  ModelAllowanceGateway,
  Effect.gen(function* () {
    const models = yield* Models
    // Its span says what the call is for, and `refused` when the day's allowance is used up. `Span.outcome` goes
    // before `Effect.scoped`, so it reads the answer.
    const take: ModelAllowanceGatewayShape["take"] = Effect.fn("ModelAllowance.take")(
      function* (purpose: ModelCallPurpose): Effect.fn.Return<AllowanceAnswer, never, CurrentActor | Scope.Scope> {
        const actor = yield* CurrentActor
        const request = yield* Effect.serviceOption(HttpServerRequest.HttpServerRequest)
        const headers = O.match(request, { onNone: () => Headers.empty, onSome: (one) => carriedOf(one.headers) })
        const server = yield* models.usageServer
        return yield* server.TakeCall({ organizationId: actor.organizationId, purpose }, { headers }).pipe(
          Effect.as(taken),
          // Said once, with what the call was for: the rules then answer in the model's place.
          Effect.catchTag("DayUsedUp", () =>
            Effect.as(
              Span.line("The day's AI calls are used up", { "app.ai.purpose": purpose }),
              usedUp(usedUpSentence)
            )
          ),
          Effect.orDie
        )
      },
      <E, R>(effect: Effect.Effect<AllowanceAnswer, E, R>, purpose: ModelCallPurpose) =>
        effect.pipe(
          Span.before({ "app.ai.purpose": purpose }),
          Span.outcome<AllowanceAnswer>(AllowanceAnswer.guards.usedUp),
          Effect.scoped
        )
    )
    return ModelAllowanceGateway.of({ take })
  })
)

/** Sends the staging command as the current session and waits for its D1 projection before the finish answers. */
export const StageUploadOverCatalog = Layer.effect(
  StageUpload,
  Effect.gen(function* () {
    const models = yield* Models
    // The upload becoming an import, as the store's own finish said it before the host took the write: which import,
    // and how it ended.
    const staged = <E, R>(effect: Effect.Effect<void, E, R>, staging: Parameters<StageUploadShape["stage"]>[0]) =>
      effect.pipe(
        Span.before({ "import.id": staging.upload.id }),
        Span.after(() => ({ "import.result": "finished" })),
        Span.outcome(),
        Effect.scoped
      )
    const stage: StageUploadShape["stage"] = Effect.fn("StageUpload.stage")(function* ({
      upload,
      table,
      actor
    }): Effect.fn.Return<void, Forbidden | UploadNotFound, Scope.Scope> {
      const request = yield* Effect.serviceOption(HttpServerRequest.HttpServerRequest)
      const headers = O.match(request, { onNone: () => Headers.empty, onSome: (one) => carriedOf(one.headers) })
      const server = yield* models.catalogServer
      const member = yield* models.catalogMember
      const columns = yield* S.encodeEffect(ColumnsText)(fieldColumnsOf(matchColumns({ table, choices: [] }))).pipe(
        Effect.orDie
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
        Effect.matchEffect({
          onSuccess: () => Effect.void,
          onFailure: (failure): Effect.Effect<never, Forbidden | UploadNotFound> => {
            if (S.is(ImportNotFound)(failure)) {
              return Effect.fail(
                UploadNotFound.make({
                  reason:
                    "This upload is no longer on the server: it was cancelled or left unfinished. Choose the file again."
                })
              )
            }
            if (S.is(NotPermitted)(failure)) {
              return Effect.fail(
                Forbidden.make({
                  reason: `Finishing an upload in ${actor.organizationName} needs the editor role: ask an admin there.`,
                  required: "editor"
                })
              )
            }
            return Effect.die(failure)
          }
        })
      )
    }, staged)
    return StageUpload.of({ stage })
  })
)

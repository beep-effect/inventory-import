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
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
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
import type * as Query from "@alchemy.run/domain/Query"

import * as Span from "@beep/observability/Span"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { UploadNotFound } from "@inventory/catalog-contract/Import/Import.rejection"
import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { CatalogServerApi } from "@inventory/catalog-domain/CatalogServer.api"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { prepareConfirm, pressPicture } from "@inventory/catalog-domain/Confirm/ConfirmPress.rules"
import { ConfirmStillSaving } from "@inventory/catalog-domain/Confirm/ConfirmStillSaving.rejection"
import { DraftStore } from "@inventory/catalog-domain/Draft/DraftStore.port"
import {
  ImportNotFound,
  NoImportThere,
  NotOpen,
  NotPermitted,
  ReviewMovedOn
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
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import type { StageUploadShape } from "@inventory/catalog-domain/Import/StageUpload.port"
import { StageUpload } from "@inventory/catalog-domain/Import/StageUpload.port"
import { NotWhatWasShown, PlanBehind } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import { HasItemsInForce } from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import { NotClosed } from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import {
  ItemsStillBeingWritten,
  MoreKeptThanInForce,
  NotImported
} from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import { ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
import { ItemWriteSkip } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { matchColumns } from "@inventory/catalog-domain/Review/Mapping.rules"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { Forbidden } from "@inventory/kernel/AccessError"
import { CurrentActor } from "@inventory/kernel/Actor"
import { MemberId } from "@inventory/kernel/Ids"
import type { Member } from "@inventory/kernel/Member"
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

/** What the model holds of an import, for a log beside D1's counts. */
const heldCounts = ImportState.State.match({
  Unstaged: () => ({ status: "Unstaged" }),
  Open: (open) => ({ status: "Open", inForce: open.inForce, replaced: open.replaced }),
  Imported: (imported) => ({ status: "Imported", inForce: imported.inForce, replaced: imported.replaced }),
  TakenBack: (takenBack) => ({ status: "TakenBack", inForce: takenBack.inForce, replaced: takenBack.replaced }),
  Removed: () => ({ status: "Removed" })
})

/**
 * What the model's standing confirm planned to write, and the least it takes as written: `MarkItemsWritten` records
 * nothing past the plan, nor fewer than it can take out of force. None where no confirm stands.
 */
const plannedWrites = (held: ImportState.State): O.Option<{ readonly created: Bounds; readonly updated: Bounds }> => {
  if (ImportState.guards.Imported(held)) {
    return O.some({
      created: { most: held.created, least: Math.max(0, held.created - held.inForce) },
      updated: { most: held.updated, least: Math.max(0, held.updated - held.replaced) }
    })
  }
  if (ImportState.guards.Open(held)) {
    return O.some({
      created: { most: held.pendingCreates, least: Math.max(0, held.pendingCreates - held.inForce) },
      updated: { most: held.pendingUpdates, least: Math.max(0, held.pendingUpdates - held.replaced) }
    })
  }
  return O.none()
}

/** The least and the most a count may be. */
interface Bounds {
  readonly least: number
  readonly most: number
}

/** A count of D1's held between the bounds the model takes. */
const clampedTo: {
  (bounds: Bounds): (count: number) => number
  (count: number, bounds: Bounds): number
} = dual(2, (count: number, bounds: Bounds): number => Math.min(bounds.most, Math.max(bounds.least, count)))

/** The refusals a confirm's send is answered with, and the wait for `DraftRows` before it. */
const ConfirmRefusal = S.Union([
  ConfirmStillSaving,
  ImportNotFound,
  NotOpen,
  NotPermitted,
  NotWhatWasShown,
  PlanBehind,
  ReviewMovedOn
])
/** The refusals a take-back's send is answered with. */
const TakeBackRefusal = S.Union([
  ImportNotFound,
  ItemsStillBeingWritten,
  MoreKeptThanInForce,
  NotImported,
  NotPermitted,
  ReviewMovedOn
])
/** The refusals a reopen's send is answered with. */
const ReopenRefusal = S.Union([ImportNotFound, NotClosed, NotPermitted, ReviewMovedOn])
/** The refusals a removal's send is answered with. */
const RemoveRefusal = S.Union([HasItemsInForce, ImportNotFound, NotOpen, NotPermitted, ReviewMovedOn])

/**
 * The import's commands sent to the catalog's model as the person whose request this is (host-18, Benjamin's "Three
 * HTTP endpoints"): Confirm, Take back and Remove on the server Api, and the reopen they depend on on the member Api.
 * Each send is answered only once `DraftRows` has handled what it recorded (`ImportReview` with the receipt), so the
 * view the endpoint then answers names the import's new last change. A refusal the endpoint says in words comes back
 * typed; anything else (a model that cannot be reached, a count the model finds not adding up) is a defect, said as a
 * 500 with nothing written in D1. The one thing not to break: every send carries the press's own command id, so a
 * press sent again is answered with the first receipt.
 */
export const ImportCommandsOverCatalog = Layer.effect(
  ImportCommands,
  Effect.gen(function* () {
    const models = yield* Models
    const imports = yield* ImportStore
    const drafts = yield* DraftStore
    const plans = yield* ConfirmPlanStore
    const itemRows = yield* ItemRowStore
    const sessions = yield* SessionLookup

    const headersNow = Effect.map(Effect.serviceOption(HttpServerRequest.HttpServerRequest), (request) =>
      O.match(request, { onNone: () => Headers.empty, onSome: (one) => carriedOf(one.headers) })
    )
    // The items the review compares the rows against, as stored now, with their ids and revisions.
    const storedFor = (
      importId: ImportId,
      organizationId: Member["organizationId"]
    ): Effect.Effect<ReadonlyArray<StoredItem>> =>
      Effect.flatMap(drafts.compared({ importId }), (compared) =>
        imports.storedAmong(A.dedupe(A.map(compared.storedItems, skuKey)), organizationId)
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
        Effect.catch((failure) => Effect.logWarning("The import's rows did not catch up with its command", failure))
      )
    })
    // The import's last change as the model holds it, for a reopen; an import it has no record of is not found.
    const lastChange = Effect.fnUntraced(function* ({
      importId,
      headers
    }: {
      readonly importId: ImportId
      readonly headers: Headers.Headers
    }): Effect.fn.Return<number, ImportNotFound | NotPermitted, Scope.Scope> {
      const member = yield* models.catalogMember
      const state = yield* member.ImportStatus.get(importId, { headers, atLeast: [] }).pipe(
        Effect.catchIf(S.is(S.Union([ImportNotFound, NotPermitted])), Effect.fail, Effect.die)
      )
      const held = O.filter(
        O.fromNullOr(state),
        (one) => !ImportState.guards.Unstaged(one) && !ImportState.guards.Removed(one)
      )
      if (O.isNone(held)) return yield* ImportNotFound.make({ reason: NoImportThere })
      return held.value.changes
    })

    // The import as the model holds it now, for a bridge that compares it with D1; none where it has no record.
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
        Effect.orElseSucceed(() => O.none())
      )
    })
    // BRIDGE (host-18): where the model and D1 disagree, D1's write goes ahead (Benjamin, 2026-11-30), and the log
    // names what each holds: D1's as the endpoint counted it, the model's as it holds the import now.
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
      /** The model's refusal, logged as it came. */
      readonly refused: HasItemsInForce | MoreKeptThanInForce | NotImported | NotOpen
      readonly d1: Readonly<Record<string, number | string>>
    }): Effect.fn.Return<void, never, Scope.Scope> {
      const held = yield* heldNow({ importId, headers })
      yield* Effect.logWarning("The catalog's model and D1 disagree: D1's write goes ahead", {
        importId,
        press,
        refused,
        d1,
        model: O.match(held, { onNone: () => ({ status: "no record" }), onSome: heldCounts })
      })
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
    }): Effect.fn.Return<void, ConfirmRefused, Scope.Scope> {
      const headers = yield* headersNow
      const server = yield* models.catalogServer
      const command = yield* prepareConfirm({
        importId,
        organizationId: actor.organizationId,
        commandId,
        seen,
        shown,
        readLastChange: lastChange({ importId, headers }),
        readStoredItems: storedFor(importId, actor.organizationId),
        readAuthor: (memberId) =>
          Effect.map(
            sessions.memberNow({ id: MemberId.make(memberId), organizationId: actor.organizationId }),
            O.map((member) => member.name)
          )
      }).pipe(
        Effect.provideService(DraftStore, drafts),
        Effect.provideService(ConfirmPlanStore, plans),
        Effect.provideService(ItemRowStore, itemRows),
        Effect.catchTag("Invariant", Effect.die)
      )
      const receipt = yield* server.ConfirmImport(command, { commandId, headers }).pipe(
        Effect.catchIf(S.is(ConfirmRefusal), Effect.fail, Effect.die),
        Effect.tapErrorTag("NotOpen", (refused) =>
          disagreed({ importId, press: commandId, headers, refused, d1: { status: "open" } })
        )
      )
      yield* settled({ importId, commits: receipt.commits, headers })
    }, Effect.scoped)

    // BRIDGE (host-18): sent by the confirm's endpoint once today's batch wrote the items, with what that batch
    // counted: the created and replaced items, and the planned writes it found already there. The model takes no more
    // than its plan holds, so a count of D1's past it is sent as the model's and both are logged (D1 wins, Benjamin
    // 2026-11-30). Idempotent under the plan's id.
    const itemsWritten: ImportCommandsShape["itemsWritten"] = Effect.fn("ImportCommands.itemsWritten")(function* ({
      importId,
      actor,
      plan,
      created,
      updated,
      alreadyThere
    }): Effect.fn.Return<void, never, Scope.Scope> {
      const headers = yield* headersNow
      const held = yield* heldNow({ importId, headers })
      const planned = O.flatMap(held, plannedWrites)
      if (O.isNone(planned)) {
        return yield* Effect.logWarning("The catalog's model holds no confirm whose items D1 wrote", {
          importId,
          plan,
          d1: { created, updated, alreadyThere: alreadyThere.length }
        })
      }
      const sent = {
        created: clampedTo(created, planned.value.created),
        updated: clampedTo(updated, planned.value.updated)
      }
      if (sent.created !== created || sent.updated !== updated) {
        yield* Effect.logWarning("The catalog's model and D1 disagree on what a confirm wrote: D1's write stands", {
          importId,
          plan,
          d1: { created, updated },
          model: { planned: planned.value, sent }
        })
      }
      // The rows the plan wrote an item for that today's batch found already there; the plan's own "already" rows
      // were never a write.
      const staged = yield* O.match(S.decodeOption(ConfirmId)(plan), {
        onNone: () => Effect.succeedNone,
        onSome: (commandId) => plans.get({ organizationId: actor.organizationId, commandId })
      })
      const writes = O.match(staged, {
        onNone: () => HashSet.empty<string>(),
        onSome: (one) =>
          HashSet.fromIterable(
            A.map(A.filter(one.plan.rows, PlannedRow.isAnyOf(["ready", "update"])), (row) =>
              rowId({ rowNumber: row.rowNumber, part: O.some(row.part) })
            )
          )
      })
      const skipped = A.map(
        A.filter(alreadyThere, (row) => HashSet.has(writes, row)),
        (row) => ItemWriteSkip.make({ row, why: "alreadyThere" })
      )
      const server = yield* models.catalogServer
      const receipt = yield* server
        .MarkItemsWritten({ importId, plan, ...sent, skipped }, { commandId: `${plan}:written`, headers })
        .pipe(Effect.orDie)
      yield* settled({ importId, commits: receipt.commits, headers })
    }, Effect.scoped)

    const unwrittenPlan: ImportCommandsShape["unwrittenPlan"] = Effect.fn("ImportCommands.unwrittenPlan")(function* ({
      importId
    }): Effect.fn.Return<O.Option<string>, never, Scope.Scope> {
      const headers = yield* headersNow
      const member = yield* models.catalogMember
      const state = yield* member.ImportStatus.get(importId, { headers, atLeast: [] }).pipe(Effect.orDie)
      return O.flatMap(O.fromNullOr(state), (held) =>
        (ImportState.guards.Imported(held) || ImportState.guards.Open(held)) && held.writtenAt !== held.confirmedAt
          ? held.confirmedPlan
          : O.none()
      )
    }, Effect.scoped)

    const takeBack: ImportCommandsShape["takeBack"] = Effect.fn("ImportCommands.takeBack")(function* ({
      importId,
      commandId,
      seen,
      counts
    }): Effect.fn.Return<void, TakeBackRefused, Scope.Scope> {
      const headers = yield* headersNow
      const server = yield* models.catalogServer
      const receipt = yield* server
        .TakeBackImport(
          { importId, seen, kept: counts.kept, keptReplaced: counts.keptReplaced },
          { commandId, headers }
        )
        .pipe(
          Effect.catchIf(S.is(TakeBackRefusal), Effect.fail, Effect.die),
          Effect.tapError((refused) =>
            S.is(S.Union([MoreKeptThanInForce, NotImported]))(refused)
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

    const reopen: ImportCommandsShape["reopen"] = Effect.fn("ImportCommands.reopen")(function* ({
      importId,
      commandId
    }): Effect.fn.Return<void, ReopenRefused, Scope.Scope> {
      const headers = yield* headersNow
      const member = yield* models.catalogMember
      const seen = yield* lastChange({ importId, headers })
      const receipt = yield* member
        .ReopenImport({ importId, seen }, { commandId, headers })
        .pipe(Effect.catchIf(S.is(ReopenRefusal), Effect.fail, Effect.die))
      yield* settled({ importId, commits: receipt.commits, headers })
    }, Effect.scoped)

    const remove: ImportCommandsShape["remove"] = Effect.fn("ImportCommands.remove")(function* ({
      importId,
      commandId,
      seen
    }): Effect.fn.Return<void, RemoveRefused, Scope.Scope> {
      const headers = yield* headersNow
      const server = yield* models.catalogServer
      const receipt = yield* server.RemoveImport({ importId, seen }, { commandId, headers }).pipe(
        Effect.catchIf(S.is(RemoveRefusal), Effect.fail, Effect.die),
        // The endpoint asked D1 first: it holds the import open, with no confirm standing and no item in force.
        Effect.tapError((refused) =>
          S.is(S.Union([HasItemsInForce, NotOpen]))(refused)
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

    return ImportCommands.of({ press, confirm, itemsWritten, unwrittenPlan, takeBack, reopen, remove })
  })
)

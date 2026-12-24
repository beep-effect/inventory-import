/**
 * The site and the model host each verify the operator. Only this coordinator can issue
 * RemoveOrganization. It owns one durable checkpoint through the last model rewrite and both sweeps.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import type * as Headers from "effect/http/Headers"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { D1 } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { AccessAdminApi } from "@inventory/access-domain/AccessAdmin.api"
import { AdminSession } from "@inventory/access-domain/Actor/AdminSession.middleware"
import { CurrentOperator, Operator } from "@inventory/access-domain/Actor/Operator.context"
import * as RemoveOrganization from "@inventory/access-domain/Organization/commands/RemoveOrganization.command"
import { accessDeparture } from "@inventory/access-host/AccessDeparture"
import { OrganizationRecordsD1, departureRun } from "@inventory/access-host/OrganizationRecordsD1"
import { trialDeparture } from "@inventory/access-host/TrialDeparture"
import { catalogDeparture } from "@inventory/catalog-host/CatalogDeparture"
import type { OrganizationId, UserId } from "@inventory/kernel/Ids"
import {
  DepartureReport,
  DepartureRequest,
  OrganizationRecordKey,
  OrganizationRecords
} from "@inventory/kernel/OrganizationRecords"
import { StorageUnavailable } from "@inventory/kernel/Storage"
import { knowledgeDeparture } from "@inventory/knowledge-host/KnowledgeDeparture"

import type { catalogueOn } from "./CatalogueHistory.host.ts"
import { eraseOn, eraseRecords } from "./EraseRecords.host.ts"
import type { HostedModelsShape } from "./Models.host.ts"
import { directoriesOf, fillRecords, historyReady } from "./OrganizationRecords.host.ts"

const failed = () => StorageUnavailable.make({ during: "Write" })

const record = Effect.fn("Departure.record")(function* ({
  models,
  request,
  userId
}: {
  readonly models: HostedModelsShape
  readonly request: DepartureRequest
  readonly userId: UserId
}): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
  const admin = yield* AccessAdminApi.clientInProcess.pipe(
    Effect.provideService(
      AdminSession,
      AdminSession.of((effect) => Effect.provideService(effect, CurrentOperator, Operator.make({ userId })))
    ),
    Effect.provideContext(models.access)
  )
  yield* admin
    .RemoveOrganization(RemoveOrganization.Command.make({ organizationId: request.organizationId }), {
      commandId: `departure/${request.organizationId}`,
      consistency: "strong"
    })
    .pipe(Effect.mapError(failed))
}, Effect.scoped)

type Trial = Parameters<typeof trialDeparture>[0]

/**
 * Only the verified model host receives this coordinator.
 *
 * @category models
 */
export interface Departure {
  readonly history: O.Option<ReturnType<typeof catalogueOn>>
  readonly records: OrganizationRecords["Service"]
  readonly run: (input: {
    readonly models: HostedModelsShape
    readonly request: DepartureRequest
    readonly userId: UserId
  }) => Effect.Effect<O.Option<DepartureReport>, StorageUnavailable>
}

// The alarm releases the name before draining the repository. Never start it until D1
// can identify the object on a later request, even if the first response is lost.
const purge = Effect.fn("Departure.purge")(function* ({
  history,
  organizationId,
  repositoryId,
  saveRepository
}: {
  readonly history: Departure["history"]
  readonly organizationId: OrganizationId
  readonly repositoryId: O.Option<string>
  readonly saveRepository: (id: string) => Effect.Effect<void, StorageUnavailable>
}): Effect.fn.Return<void, StorageUnavailable> {
  if (O.isNone(history)) {
    if (O.isSome(repositoryId)) return yield* failed()
    return
  }
  const id = O.isSome(repositoryId) ? repositoryId : yield* history.value.locate(organizationId)
  if (O.isNone(id)) return
  if (O.isNone(repositoryId)) yield* saveRepository(id.value)
  yield* history.value.erase({ organizationId, repositoryId: id.value })
})

const stores = Layer.merge(Drizzle.layer, OrganizationRecordsD1)

/**
 * Select the trial authority at request time. On a normal deployment the trial connection never opens.
 *
 * @category constructors
 */
export const departureOn = Effect.fn("Departure.build")(
  function* ({
    trial,
    history
  }: {
    readonly trial: () => O.Option<Trial>
    readonly history: Departure["history"]
  }): Effect.fn.Return<Departure, never, D1 | Drizzle | OrganizationRecords> {
    const records = yield* OrganizationRecords
    const exclusive = yield* departureRun
    const sweep = yield* accessDeparture
    const children = [...(yield* catalogDeparture), ...(yield* knowledgeDeparture)]
    const trialOn = yield* Effect.context<Effect.Services<ReturnType<typeof trialDeparture>>>()
    return {
      history,
      records,
      run: Effect.fn("Departure.run")(function* ({
        models,
        request,
        userId
      }: {
        readonly models: HostedModelsShape
        readonly request: DepartureRequest
        readonly userId: UserId
      }): Effect.fn.Return<O.Option<DepartureReport>, StorageUnavailable> {
        const authority = yield* O.match(trial(), {
          onNone: () =>
            Effect.succeed({ close: records.close, sweep: (_request: DepartureRequest) => Effect.succeed(0) }),
          onSome: (connection) => trialDeparture(connection).pipe(Effect.provideContext(trialOn))
        })
        const directories = directoriesOf(models)
        if (!(yield* historyReady(directories))) return yield* failed()
        if (!(yield* authority.close(request))) return O.none()
        const organizationId = request.organizationId
        return yield* exclusive({
          request,
          execute: Effect.fnUntraced(function* ({
            holder,
            renew,
            abandoned,
            unresolved: previous,
            filled,
            recorded,
            repositoryId,
            saveRepository,
            checkpoint
          }): Effect.fn.Return<DepartureReport, StorageUnavailable> {
            const unresolved = O.isSome(previous) ? previous : yield* fillRecords({ directories, records })
            if (O.isNone(unresolved)) return yield* failed()
            if (O.isNone(previous)) yield* filled(unresolved.value)
            if (!recorded) {
              yield* records.remember([
                OrganizationRecordKey.make({ organizationId, aggregate: "Organization", instance: organizationId })
              ])
              yield* record({ models, request, userId })
              yield* checkpoint
            }
            yield* purge({ history, organizationId, repositoryId, saveRepository })
            yield* eraseRecords({ request, records, erase: eraseOn(models) }).pipe(Effect.mapError(failed))
            const trialMissing = yield* authority.sweep(request, renew)
            const primaryMissing = yield* sweep({ request, holder, children })
            return DepartureReport.make({
              abandoned,
              unresolved: unresolved.value,
              unreadableKeys: primaryMissing + trialMissing
            })
          })
        })
      })
    }
  },
  (build) => Layer.build(stores).pipe(Effect.flatMap((context) => Effect.provideContext(build, context)))
)

/**
 * No deployment binding means no departure. A caller cannot choose its own operator or indicate a prior confirmation.
 *
 * @category programs
 */
export const depart = Effect.fn("Departure.answer")(function* ({
  models,
  headers,
  request
}: {
  readonly models: HostedModelsShape
  readonly headers: Headers.Headers
  readonly request: DepartureRequest
}): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
  const operator = yield* models.sessions.operatorOf(headers).pipe(Effect.option, Effect.map(O.flatten))
  if (O.isNone(operator)) return HttpServerResponse.empty({ status: 404 })
  if (O.isNone(models.departure)) return HttpServerResponse.empty({ status: 503 })
  return yield* models.departure.value.run({ models, request, userId: operator.value }).pipe(
    Effect.flatMap(
      O.match({
        onNone: () => Effect.succeed(HttpServerResponse.empty({ status: 409 })),
        onSome: (report) => HttpServerResponse.schemaJson(DepartureReport)(report)
      })
    ),
    Effect.orElseSucceed(() => HttpServerResponse.empty({ status: 503 }))
  )
})

/**
 * A private binding path is the only transport to the coordinator.
 *
 * @category constructors
 */
export const serveDeparture = Effect.fn("Departure.serve")(function* (
  models: HostedModelsShape
): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest> {
  const incoming = yield* HttpServerRequest.HttpServerRequest
  if (incoming.method !== "POST") return HttpServerResponse.empty({ status: 405 })
  const request = yield* HttpServerRequest.schemaBodyJson(DepartureRequest, { onExcessProperty: "error" }).pipe(
    Effect.option
  )
  return O.isNone(request)
    ? HttpServerResponse.empty({ status: 400 })
    : yield* depart({ models, headers: incoming.headers, request: request.value })
})

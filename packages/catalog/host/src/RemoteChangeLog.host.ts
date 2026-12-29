/**
 * The change log read from another process: what the Worker answers, the client that asks it, and the pass that copies
 * every organization through that client.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as Digest from "effect/crypto/Digest"
import type * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpServerRequest from "effect/http/HttpServerRequest"
import type * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as RpcClient from "effect/rpc/RpcClient"
import * as RpcClientError from "effect/rpc/RpcClientError"
import * as RpcSerialization from "effect/rpc/RpcSerialization"
import * as RpcServer from "effect/rpc/RpcServer"

import type { D1 } from "@beep/d1/D1"

import type { ChangeLogShape } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { ChangeLog } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import type { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import type { Reconciliation } from "@inventory/catalog-domain/Comparison/Reconciliation.port"
import { backfill } from "@inventory/catalog-domain/Comparison/Relay.rules"
import type { RelayOutcome } from "@inventory/catalog-domain/Comparison/values/RelayOutcome.value"
import type { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageStep } from "@inventory/kernel/Storage"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { ChangeLogD1 } from "./ChangeLog.adapter.ts"
import { relayPass } from "./ComparisonCopy.host.ts"
import { UnloggedOrganizations, UnloggedOrganizationsD1 } from "./UnloggedOrganizations.adapter.ts"
import { ChangeLogRpc } from "./internal/changeLogRpc.ts"
import { lostStorage } from "./internal/lostStorage.ts"

/**
 * Each call's answer, from the change log and the organizations it is given.
 *
 * @category layers
 */
export const ChangeLogAnswers = ChangeLogRpc.toLayer(
  Effect.gen(function* () {
    const log = yield* ChangeLog
    const unlogged = yield* UnloggedOrganizations
    return ChangeLogRpc.of({
      Organizations: log.organizations,
      WithoutLog: unlogged.page,
      Head: log.head,
      Open: log.open,
      Read: log.read,
      Acknowledge: log.acknowledge,
      Prune: log.prune,
      Scan: log.scan,
      Cut: log.cut
    })
  })
)

/**
 * Answers one HTTP request from the change log on D1.
 *
 * **Gotchas**
 *
 * It reads and prunes every organization's log and asks nobody who they are. The route that serves it decides who may
 * ask.
 *
 * @category programs
 */
export const answerFromChangeLog: Effect.Effect<
  HttpServerResponse.HttpServerResponse,
  never,
  HttpServerRequest.HttpServerRequest | Scope.Scope | D1 | D1Client.D1Client | Digest.Digest
> = ChangeLogAnswers.pipe(
  Layer.provide([ChangeLogD1, UnloggedOrganizationsD1]),
  Layer.merge(RpcSerialization.layerJson),
  Layer.build,
  Effect.flatMap((answers) => ChangeLogRpc.pipe(RpcServer.toHttpEffect, Effect.flatten, Effect.provideContext(answers)))
)

const isUnanswered = S.is(RpcClientError.RpcClientError)

/** Whether the call was answered, with a refusal of its own. */
const isRefusal = <F>(error: F): error is Exclude<F, RpcClientError.RpcClientError> => !isUnanswered(error)

/** A call that never got its answer is storage that could not be reached: the relay tries its pass again. */
const orUnavailable =
  (during: StorageStep) =>
  <T, F, Env>(
    call: Effect.Effect<T, F | RpcClientError.RpcClientError, Env>
  ): Effect.Effect<T, Exclude<F, RpcClientError.RpcClientError> | StorageUnavailable, Env> =>
    Effect.mapError(call, (error) => (isRefusal(error) ? error : StorageUnavailable.make({ during })))

/** The calls, as the two services the relay asks. */
const calls = Effect.gen(function* () {
  const rpc = yield* RpcClient.make(ChangeLogRpc)
  const organizations: ChangeLogShape["organizations"] = (page) => rpc.Organizations(page).pipe(orUnavailable("Read"))
  const head: ChangeLogShape["head"] = (id) => rpc.Head(id).pipe(orUnavailable("Read"))
  const open: ChangeLogShape["open"] = (id) => rpc.Open(id).pipe(orUnavailable("Write"))
  const read: ChangeLogShape["read"] = (page) => rpc.Read(page).pipe(orUnavailable("Read"))
  const acknowledge: ChangeLogShape["acknowledge"] = (at) => rpc.Acknowledge(at).pipe(orUnavailable("Write"))
  const prune: ChangeLogShape["prune"] = (oldest) => rpc.Prune(oldest).pipe(orUnavailable("Write"))
  const scan: ChangeLogShape["scan"] = (page) => rpc.Scan(page).pipe(orUnavailable("Read"))
  const cut: ChangeLogShape["cut"] = (id) => rpc.Cut(id).pipe(orUnavailable("Read"))
  const page: ChangeLogShape["organizations"] = (asked) => rpc.WithoutLog(asked).pipe(orUnavailable("Read"))
  return {
    log: ChangeLog.of({ organizations, head, open, read, acknowledge, prune, scan, cut }),
    unlogged: UnloggedOrganizations.of({ page })
  }
})

/**
 * The change log of the app that answers at `url`, asked with the relay's secret.
 *
 * @category layers
 */
export const RemoteChangeLog = (app: {
  /** The whole address of the route that answers the calls. */
  readonly url: string
  readonly secret: Redacted.Redacted<string>
}): Layer.Layer<ChangeLog | UnloggedOrganizations, never, HttpClient.HttpClient> =>
  calls.pipe(
    Effect.map(({ log, unlogged }) => Context.make(ChangeLog, log).pipe(Context.add(UnloggedOrganizations, unlogged))),
    Layer.effectContext,
    Layer.provide(
      RpcClient.layerProtocolHttp({
        url: app.url,
        transformClient: HttpClient.mapRequest(HttpClientRequest.bearerToken(app.secret))
      })
    ),
    Layer.provide(RpcSerialization.layerJson)
  )

/** How many organizations one read asks for. */
const take = 500

/** Copies every organization that has no log, from the one after `after`. Its log is opened on the way. */
const copyUnlogged = Effect.fnUntraced(function* (
  after: O.Option<OrganizationId>
): Effect.fn.Return<
  ReadonlyArray<RelayOutcome>,
  StorageUnavailable,
  UnloggedOrganizations | ChangeLog | ComparisonCopy | Reconciliation | SecureRandom.SecureRandom
> {
  const unlogged = yield* UnloggedOrganizations
  const page = yield* unlogged.page({ after, take })
  const copied = yield* Effect.forEach(page, (organizationId) => backfill({ organizationId, take }), {
    concurrency: 1
  })
  if (page.length < take) {
    return copied
  }
  const rest = yield* copyUnlogged(A.last(page))
  return A.appendAll(copied, rest)
})

/**
 * Copies every organization of the inventory: first those without a log, which `relayPass` does not find, then one
 * pass over them all. Each half is tried again when either database cannot be reached.
 *
 * @category programs
 */
export const relayInventory = Effect.fn("Comparison.relayInventory")(function* (): Effect.fn.Return<
  ReadonlyArray<RelayOutcome>,
  StorageUnavailable,
  UnloggedOrganizations | ChangeLog | ComparisonCopy | Reconciliation | SecureRandom.SecureRandom
> {
  yield* copyUnlogged(O.none()).pipe(Effect.retry(lostStorage))
  return yield* relayPass()
})

/**
 * Reconcile journal-confirmed records through the capture owner's authenticated HTTP transport.
 * @packageDocumentation
 */

import * as Util from "node:util"

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { BrowserContext } from "playwright-core"

import { cleanupRecord } from "./Cleanup.task.ts"
import { CleanupReport } from "./CleanupControl.task.ts"
import { Decision } from "./Guard.rules.ts"
import { GuardRequest } from "./Guard.schema.ts"
import type { RecordJournalError } from "./RecordJournal.service.ts"
import { RecordJournal } from "./RecordJournal.service.ts"
import { currentRecords, openRequests } from "./RecordList.rules.ts"
import { guard } from "./RequestGuard.rules.ts"
import type { SessionPace } from "./SessionPace.task.ts"
import type { RecordList } from "./Target.schema.ts"
import { Target } from "./Target.schema.ts"

const field: {
  (path: string): (record: unknown) => unknown
  (record: unknown, path: string): unknown
} = dual(2, (record: unknown, path: string): unknown =>
  A.reduce(Str.split(path, "."), record, (value, key): unknown =>
    P.isObject(value) && R.has(value, key) ? value[key] : undefined
  )
)

type Adapter = NonNullable<Target["httpCleanup"]>[number]
interface Owner {
  readonly target: Target
  readonly context: BrowserContext
  readonly pace: SessionPace
}

interface LiveRead {
  readonly id: unknown
  readonly name: unknown
  readonly version: string
}

const readRecord: {
  (adapter: Adapter): (body: unknown) => LiveRead | undefined
  (body: unknown, adapter: Adapter): LiveRead | undefined
} = dual(2, (body: unknown, adapter: Adapter): LiveRead | undefined => {
  if (!A.every(adapter.requires, (check) => Util.isDeepStrictEqual(field(body, check.field), check.value)))
    return undefined
  const version = field(body, adapter.version)
  const valid =
    adapter.versionType === "integer" ? P.isNumber(version) && Number.isSafeInteger(version) : P.isString(version)
  return valid ? { id: field(body, adapter.id), name: field(body, adapter.name), version: String(version) } : undefined
})

interface HttpRequest {
  readonly records: RecordList
  readonly url: string
  readonly method: "GET" | "DELETE"
  readonly body?: string
}

interface PreparedHttp {
  readonly decision: Decision
  readonly send: Effect.Effect<unknown, string>
}

const prepareHttp: {
  (request: HttpRequest): (owner: Owner) => PreparedHttp
  (owner: Owner, request: HttpRequest): PreparedHttp
} = dual(2, (owner: Owner, request: HttpRequest): PreparedHttp => {
  const { target, context, pace } = owner
  const { records, url, method, body } = request
  const payload: { readonly headers: Record<string, string>; readonly body?: string } =
    body === undefined
      ? { headers: {} }
      : { headers: { "content-type": "application/json", origin: new URL(url).origin }, body }
  const decide = (count: number) =>
    guard({
      target,
      records,
      req: GuardRequest.make({ url, method, ...payload, socket: false, apiRequestsLastMinute: count })
    })
  const send = pace.action(
    Effect.gen(function* () {
      const decision = yield* pace.request(url, decide)
      if (!Decision.guards.Pass(decision)) return yield* Effect.fail("The session withheld the request")
      const response = yield* Effect.acquireRelease(
        Effect.tryPromise({
          try: () =>
            context.request.fetch(url, {
              method,
              headers: payload.headers,
              ...(payload.body === undefined ? {} : { data: payload.body }),
              maxRedirects: 0,
              maxRetries: 0,
              timeout: 15000
            }),
          catch: () => "The target did not confirm the request"
        }),
        (value) => Effect.promise(() => value.dispose())
      )
      if (method === "DELETE") {
        if (response.status() !== 204) return yield* Effect.fail("The target did not confirm conditional removal")
        return undefined
      }
      if (response.status() !== 200) return yield* Effect.fail("The live record could not be read")
      const json: unknown = yield* Effect.tryPromise({
        try: () => response.json(),
        catch: () => "Invalid read response"
      })
      return json
    }).pipe(Effect.scoped)
  )
  return { decision: decide(0), send }
})

const forOperation: {
  (operation: string): (target: Target) => Adapter | undefined
  (target: Target, operation: string): Adapter | undefined
} = dual(2, (target: Target, operation: string): Adapter | undefined => {
  const matching = A.filter(target.httpCleanup ?? [], (adapter) => A.contains(adapter.operations, operation))
  const [adapter] = matching
  if (matching.length !== 1 || adapter === undefined) return undefined
  const origin = URL.parse(adapter.origin)
  return origin?.origin === adapter.origin && origin.host === target.apiHost ? adapter : undefined
})

const recover: {
  (pending: RecordList.Pending): (owner: Owner) => Effect.Effect<void, RecordJournalError | string, RecordJournal>
  (owner: Owner, pending: RecordList.Pending): Effect.Effect<void, RecordJournalError | string, RecordJournal>
} = dual(
  2,
  Effect.fn("Map.recoverHttpCreate")(function* (
    owner: Owner,
    pending: RecordList.Pending
  ): Effect.fn.Return<void, RecordJournalError | string, RecordJournal> {
    const adapter = forOperation(owner.target, pending.operation)
    const lookup = adapter?.lookup
    if (
      adapter === undefined ||
      lookup === undefined ||
      pending.name === undefined ||
      pending.ids === undefined ||
      A.isReadonlyArrayNonEmpty(pending.ids) ||
      !/^\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+$/.test(lookup.route)
    )
      return
    const journal = yield* RecordJournal
    yield* journal.reconcileCreate({
      requestId: pending.requestId,
      prepare: ({ records, name }) => {
        const url = new URL(lookup.route, adapter.origin)
        url.searchParams.set(lookup.queryKey, name)
        const request = prepareHttp(owner, { records, url: url.href, method: "GET" })
        return {
          decision: request.decision,
          lookup: request.send.pipe(
            Effect.map((result) => {
              const items = field(result, lookup.items)
              if (
                field(result, lookup.remaining) !== 0 ||
                !A.isArray(items) ||
                !A.every(items, (item) => P.isString(field(item, adapter.name)))
              )
                return undefined
              const matches = A.filter(items, (item) => field(item, adapter.name) === name)
              return {
                exhaustive: true,
                matches: A.map(matches, (item) => {
                  const version = field(item, lookup.createdVersion)
                  const createdVersion =
                    adapter.versionType === "integer"
                      ? P.isNumber(version) && Number.isSafeInteger(version)
                        ? String(version)
                        : undefined
                      : version
                  return { id: field(item, adapter.id), name, createdVersion }
                })
              }
            })
          )
        }
      }
    })
  })
)

const clean: {
  (receipt: RecordList.Confirmed): (owner: Owner) => Effect.Effect<string, RecordJournalError | string, RecordJournal>
  (owner: Owner, receipt: RecordList.Confirmed): Effect.Effect<string, RecordJournalError | string, RecordJournal>
} = dual(
  2,
  Effect.fn("Map.cleanupHttpRecord")(function* (
    owner: Owner,
    receipt: RecordList.Confirmed
  ): Effect.fn.Return<string, RecordJournalError | string, RecordJournal> {
    const { target } = owner
    const adapter = forOperation(target, receipt.operation)
    if (adapter === undefined) return "no unique cleanup adapter for the journal operation"
    const rule = A.filter(
      target.rules,
      (item) =>
        Target.address.guards.Http(item.address) &&
        item.address.method === "DELETE" &&
        item.address.route === adapter.route
    )
    const action = rule[0]?.action
    if (
      rule.length !== 1 ||
      action === undefined ||
      !Target.action.guards.Delete(action) ||
      action.idField !== "route.id" ||
      !/^\/(?:[A-Za-z0-9_-]+\/)*:id$/.test(adapter.route) ||
      !/^[A-Za-z0-9_-]+$/.test(receipt.id) ||
      adapter.versionKey === adapter.commandKey
    )
      return "cleanup adapter and authorized delete rule do not match"
    const requestId = yield* Effect.sync(() => SecureRandom.uuidV4Unsafe())
    const url = adapter.origin + Str.replace(adapter.route, /:id$/, receipt.id)
    const expected = adapter.versionType === "integer" ? Number(receipt.version) : receipt.version
    if (P.isNumber(expected) && (!Number.isSafeInteger(expected) || String(expected) !== receipt.version))
      return "recorded version cannot be sent as an exact integer"
    const encoded = yield* S.encodeEffect(S.fromJsonString(S.Json))({
      [adapter.versionKey]: expected,
      ...(adapter.commandKey === undefined ? {} : { [adapter.commandKey]: requestId })
    }).pipe(Effect.mapError(() => "Invalid conditional delete body"))
    return yield* cleanupRecord({
      target,
      requestId,
      id: receipt.id,
      action,
      operation: "DELETE " + adapter.route,
      prepareRead: ({ records }) => {
        const prepared = prepareHttp(owner, { records, url, method: "GET" })
        return {
          decision: prepared.decision,
          read: prepared.send.pipe(Effect.map((body) => readRecord(body, adapter)))
        }
      },
      prepareConditionalDelete: ({ records }) => {
        const prepared = prepareHttp(owner, { records, url, method: "DELETE", body: encoded })
        return { decision: prepared.decision, send: Effect.asVoid(prepared.send) }
      }
    })
  })
)

/** Run each conditional cleanup through the same guarded, paced session as capture.
 * @category programs
 */
export const cleanupHttpRecords = Effect.fn("Map.cleanupHttpRecords")(function* (
  owner: Owner
): Effect.fn.Return<CleanupReport, RecordJournalError, RecordJournal> {
  const journal = yield* RecordJournal
  const before = yield* journal.read
  for (const request of HashMap.values(openRequests(before))) {
    // Incomplete or contradictory lookup results stay in the report and continue to block deletions.
    yield* recover(owner, request).pipe(
      Effect.ignore({ log: "Debug", message: "A pending create was not recovered and stays in the report" })
    )
  }
  const initial = yield* journal.read
  const retained: Array<{ readonly id: string; readonly reason: string }> = []
  const removed: Array<string> = []
  for (const record of HashMap.values(currentRecords(initial))) {
    const outcome = yield* Effect.result(clean(owner, record))
    if (Result.isFailure(outcome))
      retained.push({ id: record.id, reason: "Inspect the journal and live record before retrying" })
    else if (outcome.success === "removed") removed.push(record.id)
    else retained.push({ id: record.id, reason: outcome.success })
  }
  const latest = yield* journal.read
  return CleanupReport.make({
    target: initial.target,
    retained,
    removed,
    pending: openRequests(latest).pipe(HashMap.values, A.fromIterable)
  })
})

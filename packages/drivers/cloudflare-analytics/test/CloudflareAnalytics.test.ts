/**
 * Replay synthetic Cloudflare envelopes through Effect's real GraphQL client.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as GraphQLClientError from "effect/graphql/GraphQLClientError"
import type * as GraphQLProtocol from "effect/graphql/GraphQLProtocol"

import { AnalyticsUnavailable, DayOfRequests } from "@beep/cloudflare-analytics/Analytics"
import { CloudflareAnalytics } from "@beep/cloudflare-analytics/CloudflareAnalytics"

const replay = (execute: GraphQLProtocol.GraphQLProtocol["Service"]["execute"]) =>
  Layer.build(CloudflareAnalytics.layerTest(execute)).pipe(Effect.map(Context.get(CloudflareAnalytics)))
const day = "2026-12-31"
const worker = {
  data: {
    viewer: { accounts: [{ workersInvocationsAdaptive: [{ sum: { requests: 22, errors: 2, subrequests: 8 } }] }] }
  },
  errors: null
}
const database = { data: { viewer: { accounts: [{ d1AnalyticsAdaptiveGroups: [{ sum: { rowsWritten: 35 } }] }] } } }
describe("dayOfRequests", () => {
  it.effect(
    "keeps the next UTC midnight out and selects one database",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AnalyticsUnavailable | S.SchemaError, Scope.Scope> {
      const analytics = yield* replay((request) => {
        if (request.operationName === "WorkerDay") {
          expect(request.variables).toEqual({
            account: "account",
            start: "2026-12-31T00:00:00.000Z",
            end: "2027-01-01T00:00:00.000Z",
            script: "site"
          })
          expect(request.query).toContain("datetime_lt: $end")
          return Effect.succeed({ body: worker })
        }
        expect(request.variables).toEqual({ account: "account", database: "db", day })
        return Effect.succeed({ body: database })
      })
      const totals = yield* analytics.dayOfRequests({ day, scriptName: "site", databaseId: "db" })
      assertSome(totals.rowsWritten, 35)
      const json = yield* DayOfRequests.json(totals)
      expect(json).toBe('{"requests":22,"errors":2,"subrequests":8,"rowsWritten":35}')
    })
  )
  it.effect(
    "omits D1 and the script filter for account totals",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, AnalyticsUnavailable | S.SchemaError, Scope.Scope> {
      const analytics = yield* replay((request) => {
        expect(request.operationName).toBe("WorkerDay")
        expect(request.variables).not.toHaveProperty("script")
        return Effect.succeed({ body: { data: { viewer: { accounts: [{ workersInvocationsAdaptive: [] }] } } } })
      })
      const totals = yield* analytics.dayOfRequests({ day })
      assertNone(totals.rowsWritten)
      const json = yield* DayOfRequests.json(totals)
      expect(json).toBe('{"requests":0,"errors":0}')
    })
  )
  it.effect(
    "refuses malformed, inaccessible and partial results",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, DayOfRequests, Scope.Scope> {
      for (const body of [
        { data: { viewer: { accounts: [] } } },
        { data: { viewer: { accounts: [{ workersInvocationsAdaptive: [{ sum: { requests: -1, errors: 0 } }] }] } } },
        { ...worker, errors: [{ message: "private detail" }] }
      ]) {
        const analytics = yield* replay(() => Effect.succeed({ body }))
        const failure = yield* Effect.flip(analytics.dayOfRequests({ day }))
        expect(failure).toBeInstanceOf(AnalyticsUnavailable)
        expect(failure.message).not.toContain("private detail")
      }
    })
  )
  it.effect(
    "refuses fractional Worker requests and D1 writes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, DayOfRequests, Scope.Scope> {
      const fractionalWorker = {
        data: { viewer: { accounts: [{ workersInvocationsAdaptive: [{ sum: { requests: 1.5, errors: 0 } }] }] } }
      }
      const fractionalDatabase = {
        data: { viewer: { accounts: [{ d1AnalyticsAdaptiveGroups: [{ sum: { rowsWritten: 2.5 } }] }] } }
      }
      const workers = yield* replay(() => Effect.succeed({ body: fractionalWorker }))
      const writes = yield* replay((request) =>
        Effect.succeed({ body: request.operationName === "WorkerDay" ? worker : fractionalDatabase })
      )
      const workerFailure = yield* Effect.flip(workers.dayOfRequests({ day }))
      const writeFailure = yield* Effect.flip(writes.dayOfRequests({ day, databaseId: "db" }))
      expect(workerFailure).toBeInstanceOf(AnalyticsUnavailable)
      expect(writeFailure).toBeInstanceOf(AnalyticsUnavailable)
    })
  )
  it.effect(
    "reports a transport failure on either query without exposing its details or returning partial totals",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, DayOfRequests, Scope.Scope> {
      for (const operation of ["WorkerDay", "DatabaseDay"]) {
        const analytics = yield* replay((request) =>
          request.operationName === operation
            ? Effect.fail(GraphQLClientError.TransportError.make({ description: "private detail" }))
            : Effect.succeed({ body: request.operationName === "WorkerDay" ? worker : database })
        )
        const failure = yield* Effect.flip(analytics.dayOfRequests({ day, databaseId: "db" }))
        expect(failure).toBeInstanceOf(AnalyticsUnavailable)
        expect(failure.message).not.toContain("private detail")
      }
    })
  )
  it.effect(
    "refuses an impossible calendar date",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, DayOfRequests, Scope.Scope> {
      const analytics = yield* replay(() => Effect.succeed({ body: worker }))
      const failure = yield* Effect.flip(analytics.dayOfRequests({ day: "2026-02-29" }))
      expect(failure).toBeInstanceOf(AnalyticsUnavailable)
    })
  )
})

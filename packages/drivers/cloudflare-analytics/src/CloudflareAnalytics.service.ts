/**
 * Account analytics for the operator CLI. Cloudflare cannot partition these totals by organization.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Stream from "effect/Stream"
import * as GraphQL from "effect/graphql/GraphQL"
import * as GraphQLClient from "effect/graphql/GraphQLClient"
import * as GraphQLGroup from "effect/graphql/GraphQLGroup"
import * as GraphQLProtocol from "effect/graphql/GraphQLProtocol"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { AnalyticsUnavailable, Count, DayOfRequests } from "./Analytics.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Reads allowed to the account operator
 *
 * @category services
 */
export interface CloudflareAnalyticsShape {
  /** Omitting the script selects every Worker. D1 totals are independent of the script. */
  readonly dayOfRequests: (input: {
    readonly day: string
    readonly scriptName?: string
    readonly databaseId?: string
  }) => Effect.Effect<DayOfRequests, AnalyticsUnavailable>
}

/**
 * Cloudflare account analytics for the operator
 *
 * @category services
 */
export class CloudflareAnalytics extends Context.Service<CloudflareAnalytics, CloudflareAnalyticsShape>()(
  $I.id("CloudflareAnalytics")
) {
  /** Read credentials only when the command runs.
   * @category layers
   */
  static readonly layer = Layer.effect(
    CloudflareAnalytics,
    Effect.gen(function* () {
      const token = yield* Config.Redacted("CLOUDFLARE_ANALYTICS_TOKEN")
      const account = yield* Config.String("CLOUDFLARE_ACCOUNT_ID")
      const http = yield* HttpClient.HttpClient
      const protocol = yield* GraphQLProtocol.makeHttp({ url: "https://api.cloudflare.com/client/v4/graphql" }).pipe(
        Effect.provideService(HttpClient.HttpClient, HttpClient.mapRequest(http, HttpClientRequest.bearerToken(token)))
      )
      const dayOfRequests: CloudflareAnalyticsShape["dayOfRequests"] = yield* reader({ protocol, account })
      return CloudflareAnalytics.of({ dayOfRequests })
    }).pipe(
      Effect.mapError(() =>
        AnalyticsUnavailable.make({
          message: "Set CLOUDFLARE_ANALYTICS_TOKEN and CLOUDFLARE_ACCOUNT_ID to read Cloudflare analytics."
        })
      )
    )
  )

  /**
   * Replay recorded responses through the GraphQL decoder without reading configuration
   *
   * @category layers
   */
  static readonly layerTest = (execute: GraphQLProtocol.GraphQLProtocol["Service"]["execute"]) =>
    Layer.effect(
      CloudflareAnalytics,
      Effect.gen(function* () {
        const dayOfRequests: CloudflareAnalyticsShape["dayOfRequests"] = yield* reader({
          protocol: { execute, subscribe: () => Stream.empty },
          account: "account"
        })
        return CloudflareAnalytics.of({ dayOfRequests })
      })
    )
}

const workers = GraphQL.query("WorkerDay", {
  document: `query WorkerDay($account: string!, $script: string, $start: Time!, $end: Time!) {
    viewer {
      accounts(filter: {accountTag: $account}) {
        workersInvocationsAdaptive(limit: 1, filter: {scriptName: $script, datetime_geq: $start, datetime_lt: $end}) {
          sum { requests errors subrequests }
        }
      }
    }
  }`,
  variables: { account: S.NonEmptyString, script: S.optionalKey(S.NonEmptyString), start: S.String, end: S.String },
  result: S.Struct({
    viewer: S.Struct({
      accounts: S.Tuple([
        S.Struct({
          workersInvocationsAdaptive: S.Array(
            S.Struct({ sum: S.Struct({ requests: Count, errors: Count, subrequests: S.OptionFromOptionalKey(Count) }) })
          ).check(S.isMaxLength(1))
        })
      ])
    })
  })
})

const writes = GraphQL.query("DatabaseDay", {
  document: `query DatabaseDay($account: string!, $database: string!, $day: Date!) {
    viewer {
      accounts(filter: {accountTag: $account}) {
        d1AnalyticsAdaptiveGroups(limit: 1, filter: {databaseId: $database, date_geq: $day, date_leq: $day}) {
          sum { rowsWritten }
        }
      }
    }
  }`,
  variables: { account: S.NonEmptyString, database: S.NonEmptyString, day: S.String },
  result: S.Struct({
    viewer: S.Struct({
      accounts: S.Tuple([
        S.Struct({
          d1AnalyticsAdaptiveGroups: S.Array(S.Struct({ sum: S.Struct({ rowsWritten: Count }) })).check(
            S.isMaxLength(1)
          )
        })
      ])
    })
  })
})

/** Cloudflare sends errors as null on success. Effect accepts a list or an absent key. */
const normalize = (body: unknown) =>
  P.hasProperty(body, "errors") && P.isNull(body.errors) ? { ...body, errors: [] } : body

/** Build the same client over a live or recorded transport. */
const reader = Effect.fn("CloudflareAnalytics.reader")(function* ({
  protocol,
  account
}: {
  readonly protocol: GraphQLProtocol.GraphQLProtocol["Service"]
  readonly account: string
}): Effect.fn.Return<CloudflareAnalyticsShape["dayOfRequests"]> {
  const client = yield* GraphQLClient.make(GraphQLGroup.make(workers, writes)).pipe(
    Effect.provideService(GraphQLProtocol.GraphQLProtocol, {
      ...protocol,
      execute: (request) =>
        protocol.execute(request).pipe(Effect.map((response) => ({ ...response, body: normalize(response.body) })))
    })
  )
  const unavailable = () =>
    AnalyticsUnavailable.make({
      message: "Cloudflare analytics unavailable. Check account access, Worker name, database ID and date range."
    })
  const dayOfRequests: CloudflareAnalyticsShape["dayOfRequests"] = Effect.fn("CloudflareAnalytics.dayOfRequests")(
    function* ({ day, scriptName, databaseId }): Effect.fn.Return<DayOfRequests, AnalyticsUnavailable> {
      const date = DateTime.make(day)
      if (O.isNone(date) || DateTime.formatIsoDateUtc(date.value) !== day) {
        return yield* AnalyticsUnavailable.make({ message: "Use a calendar day in YYYY-MM-DD format." })
      }
      const end = date.value.pipe(DateTime.add({ days: 1 }), DateTime.formatIso)
      const result = yield* client
        .WorkerDay({
          account,
          start: DateTime.formatIso(date.value),
          end,
          ...O.match(O.fromUndefinedOr(scriptName), { onNone: () => ({}), onSome: (script) => ({ script }) })
        })
        .pipe(Effect.mapError(unavailable))
      const totals = A.head(result.viewer.accounts[0].workersInvocationsAdaptive).pipe(
        O.match({
          onNone: () => ({ requests: 0, errors: 0, subrequests: O.none<number>() }),
          onSome: ({ sum }) => sum
        })
      )
      const database = O.fromUndefinedOr(databaseId)
      if (O.isNone(database)) return DayOfRequests.make({ ...totals, rowsWritten: O.none() })
      const d1 = yield* client
        .DatabaseDay({ account, database: database.value, day })
        .pipe(Effect.mapError(unavailable))
      const rowsWritten = A.reduce(
        d1.viewer.accounts[0].d1AnalyticsAdaptiveGroups,
        0,
        (acc, row) => acc + row.sum.rowsWritten
      )
      return DayOfRequests.make({ ...totals, rowsWritten: O.some(rowsWritten) })
    }
  )
  return dayOfRequests
})

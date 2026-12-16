/**
 * Compile-time and runtime consumer test using only public exports and injected Effect Layers.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"

import {
  ConnectionKey,
  QuickBooksConnection,
  QuickBooksEnvironment,
  QuickBooksOAuthConfig,
  RealmId,
  TenantId
} from "@beep/quickbooks-online/Config"
import { QuickBooksConnectionStore, QuickBooksConnectionStoreMemory } from "@beep/quickbooks-online/Credentials"
import type { QuickBooksApiError } from "@beep/quickbooks-online/Errors"
import { QuickBooksRequestOptions } from "@beep/quickbooks-online/Model"
import {
  QuickBooksCredentialsFromOAuth,
  QuickBooksOAuthLive,
  QuickBooksOAuthStateStoreMemory
} from "@beep/quickbooks-online/OAuth"
import {
  createCustomer,
  getBalanceSheetReport,
  getInvoicePdf,
  queryCustomerStream,
  readCompanyInfo,
  readEntitlements
} from "@beep/quickbooks-online/Operations"
import { QuickBooksQueryPagination } from "@beep/quickbooks-online/Pagination"
import { QuickBooksProtocolLive } from "@beep/quickbooks-online/Protocol"
import { QuickBooksRetryDefault } from "@beep/quickbooks-online/Retry"
import { fakeHttpClientLayer } from "@beep/quickbooks-online/TestLayer"

import { jsonResponse, withLayer } from "./support/testHelpers.ts"

describe("QuickBooks Online public consumer integration", () => {
  it.effect(
    "compiles and runs an end-to-end consumer from public exports and injected Layers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, QuickBooksApiError> {
      const nowMillis = yield* Clock.currentTimeMillis
      const now = DateTime.makeUnsafe(nowMillis)
      const connectionKey = ConnectionKey.make({
        environment: QuickBooksEnvironment.Enum.Sandbox,
        tenantId: TenantId.make("consumer-tenant"),
        realmId: RealmId.make("9130350000004321")
      })

      const httpLayer = fakeHttpClientLayer((request) => {
        const url = new URL(request.url)
        if (Str.endsWith("/companyinfo/9130350000004321")(url.pathname)) {
          return jsonResponse({
            body: {
              CompanyInfo: {
                Id: "1",
                SyncToken: "0",
                CompanyName: "Consumer Sandbox LLC",
                DefaultTimeZone: "America/Los_Angeles"
              }
            },
            headers: R.singleton("intuit_tid", "tid-ci")
          })
        }
        if (Str.endsWith("/customer")(url.pathname) && request.method === "POST") {
          return jsonResponse({
            body: { Customer: { Id: "88", SyncToken: "0", DisplayName: "Northwind" } },
            headers: R.singleton("intuit_tid", "tid-cust")
          })
        }
        if (Str.endsWith("/query")(url.pathname)) {
          return jsonResponse({
            body: { QueryResponse: { Customer: [{ Id: "88", DisplayName: "Northwind" }] } }
          })
        }
        if (Str.endsWith("/reports/BalanceSheet")(url.pathname)) {
          return jsonResponse({
            body: { Header: { ReportName: "BalanceSheet" }, Columns: {}, Rows: {} }
          })
        }
        if (Str.endsWith("/invoice/55/pdf")(url.pathname)) {
          return Effect.succeed(
            new Response(new TextEncoder().encode("%PDF-1.4 INV-55"), {
              status: 200,
              headers: R.singleton("content-type", "application/pdf")
            })
          )
        }
        return Effect.succeed(
          new Response(
            "<EntitlementsResponse><QboCompany>true</QboCompany><PlanName>QBOPlus</PlanName></EntitlementsResponse>",
            { status: 200, headers: R.singleton("content-type", "application/xml") }
          )
        )
      })

      const oauthConfig = QuickBooksOAuthConfig.make({
        environment: QuickBooksEnvironment.Enum.Sandbox,
        clientId: Redacted.make("consumer-client-id"),
        clientSecret: Redacted.make("consumer-client-secret"),
        redirectUri: "https://consumer.example.test/callback"
      })

      const storeLayer = QuickBooksConnectionStoreMemory
      const oauthLayer = QuickBooksOAuthLive(oauthConfig).pipe(
        Layer.provide(Layer.mergeAll(httpLayer, storeLayer, QuickBooksOAuthStateStoreMemory))
      )
      const credentialsLayer = QuickBooksCredentialsFromOAuth(connectionKey).pipe(Layer.provide(oauthLayer))
      const protocolLayer = QuickBooksProtocolLive.pipe(
        Layer.provide(Layer.mergeAll(httpLayer, credentialsLayer, QuickBooksRetryDefault))
      )
      const appLayer = Layer.mergeAll(storeLayer, protocolLayer)

      yield* withLayer(
        Effect.gen(function* () {
          const store = yield* QuickBooksConnectionStore
          yield* store.put(
            QuickBooksConnection.make({
              key: connectionKey,
              accessToken: Redacted.make("consumer-access-token"),
              refreshToken: Redacted.make("consumer-refresh-token"),
              accessTokenExpiresAt: DateTime.add(now, { hours: 1 }),
              refreshTokenExpiresAt: DateTime.add(now, { days: 30 })
            })
          )

          const company = yield* readCompanyInfo()
          expect(company.entity.CompanyName).toBe("Consumer Sandbox LLC")

          const created = yield* createCustomer({
            body: { DisplayName: "Northwind" },
            options: QuickBooksRequestOptions.make({ requestId: O.some("consumer-req-1") })
          })
          expect(created.entity.Id).toBe("88")

          const streamed = yield* Stream.runCollect(
            queryCustomerStream({ pagination: QuickBooksQueryPagination.make({ pageSize: 10 }) })
          )
          expect(A.fromIterable(streamed).length).toBe(1)

          const report = yield* getBalanceSheetReport({ params: { date_macro: "This Fiscal Year-to-date" } })
          expect(report.reportName).toEqual(O.some("BalanceSheet"))

          const pdfChunks = yield* Stream.runCollect(getInvoicePdf({ entityId: "55" }))
          expect(A.fromIterable(pdfChunks).length).toBeGreaterThan(0)

          const entitlements = yield* readEntitlements()
          expect(entitlements.qboCompany).toBe(true)
          expect(entitlements.planName).toEqual(O.some("QBOPlus"))
        }),
        appLayer
      )
    })
  )
})

/**
 * Offline acceptance tests for the opt-in sandbox scenario; no browser, credentials or network.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as HttpBody from "effect/http/HttpBody"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"

import { QuickBooksEnvironment, QuickBooksOAuthConfig } from "@beep/quickbooks-online/Config"
import { fakeHttpClientLayer } from "@beep/quickbooks-online/TestLayer"

import type { CommandFailed } from "../src/Cli.errors.ts"
import { sandboxRedirect, sandboxScenario } from "../src/commands/QuickBooks/QuickBooksSandbox.task.ts"

const redirectUri = "http://localhost:8765/callback"
const config = QuickBooksOAuthConfig.make({
  environment: QuickBooksEnvironment.Enum.Sandbox,
  redirectUri,
  clientId: Redacted.make("synthetic-client"),
  clientSecret: Redacted.make("synthetic-secret")
})

const consent = (url: string) =>
  Effect.sync(() => {
    const started = new URL(url)
    expect(started.searchParams.get("redirect_uri")).toBe(redirectUri)
    const callback = new URL(redirectUri)
    const state = started.searchParams.get("state")
    if (state !== null) callback.searchParams.set("state", state)
    callback.searchParams.set("code", "synthetic-code")
    callback.searchParams.set("realmId", "9130350000000001")
    return Redacted.make(callback.href)
  })

describe("QuickBooks sandbox acceptance", () => {
  it("restricts the redirect to a registered fixed-port HTTP loopback path", () => {
    assertSome(sandboxRedirect(redirectUri), new URL(redirectUri))
    assertSome(sandboxRedirect("http://127.0.0.1:8765/callback"), new URL("http://127.0.0.1:8765/callback"))
    assertNone(sandboxRedirect("https://example.com/callback"))
    assertNone(sandboxRedirect("http://localhost/callback"))
    assertNone(sandboxRedirect("http://localhost:8765/"))
    assertNone(sandboxRedirect("http://localhost:8765/callback?code=secret"))
    assertNone(sandboxRedirect("http://localhost:8765/callback#fragment"))
    assertNone(sandboxRedirect("http://user@localhost:8765/callback"))
  })

  it.effect(
    "exchanges, reads, writes, verifies, refreshes, and revokes in order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed, Scope.Scope> {
      const calls: Array<string> = []
      const reports: Array<string> = []
      let name = ""
      let tokenCalls = 0
      const httpLayer = fakeHttpClientLayer(
        Effect.fnUntraced(function* (request: HttpClientRequest.HttpClientRequest): Effect.fn.Return<Response> {
          if (Str.includes("/tokens/bearer")(request.url)) {
            tokenCalls += 1
            calls.push(tokenCalls === 1 ? "exchange" : "refresh")
            return Response.json({
              token_type: "bearer",
              access_token: `synthetic-access-${tokenCalls}`,
              refresh_token: `synthetic-refresh-${tokenCalls}`,
              expires_in: 3600,
              x_refresh_token_expires_in: 86400
            })
          }
          if (Str.includes("/tokens/revoke")(request.url)) {
            calls.push("revoke")
            assertTrue(request.body instanceof HttpBody.Uint8Array)
            expect(new TextDecoder().decode(request.body.body)).toContain("synthetic-refresh-2")
            return new Response("", { status: 200 })
          }
          expect(Str.startsWith("https://sandbox-quickbooks.api.intuit.com/")(request.url)).toBe(true)
          expect(request.headers.authorization).toBe(`Bearer synthetic-access-${tokenCalls}`)
          if (Str.includes("/companyinfo/")(request.url)) {
            calls.push("CompanyInfo")
            return Response.json({ CompanyInfo: { Id: "1", SyncToken: "0", CompanyName: "Synthetic" } })
          }
          if (request.method === "POST") {
            assertTrue(request.body instanceof HttpBody.Uint8Array)
            calls.push("create")
            const payload = yield* S.decodeEffect(S.fromJsonString(S.Struct({ DisplayName: S.String })))(
              new TextDecoder().decode(request.body.body)
            ).pipe(Effect.orElseSucceed(() => ({ DisplayName: "" })))
            name = payload.DisplayName
            expect(name).toMatch(/^Beep Sandbox [0-9a-f-]{36}$/u)
            return Response.json({ Customer: { Id: "42", DisplayName: name } })
          }
          if (Str.includes("/query")(request.url)) {
            calls.push("query")
            expect(new URL(request.url).searchParams.get("query")).toBe(
              `SELECT * FROM Customer WHERE DisplayName = '${name}'`
            )
            return Response.json({ QueryResponse: { Customer: [{ Id: "42", DisplayName: name }] } })
          }
          calls.push("read")
          expect(Str.includes("/customer/42")(request.url)).toBe(true)
          return Response.json({ Customer: { Id: "42", DisplayName: name } })
        })
      )
      const context = yield* Layer.build(httpLayer)
      yield* sandboxScenario({
        config,
        consent,
        report: (message) =>
          Effect.sync(() => {
            reports.push(message)
          })
      }).pipe(Effect.provideContext(context))
      expect(calls).toEqual(["exchange", "CompanyInfo", "create", "read", "query", "refresh", "CompanyInfo", "revoke"])
      expect(reports).toEqual([
        "Authorization: succeeded",
        "CompanyInfo read: succeeded",
        "Synthetic Customer created: succeeded",
        "Customer read-back: succeeded",
        "Customer query: succeeded",
        "Forced token refresh: succeeded",
        "CompanyInfo read after refresh: succeeded",
        "Disconnect: succeeded"
      ])
    })
  )

  it.effect(
    "revokes after a failed accounting call without leaking the fault payload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void, Scope.Scope> {
      const calls: Array<string> = []
      const httpLayer = fakeHttpClientLayer((request) =>
        Effect.sync(() => {
          if (Str.includes("/tokens/bearer")(request.url)) {
            return Response.json({
              token_type: "bearer",
              access_token: "synthetic-access",
              refresh_token: "synthetic-refresh",
              expires_in: 3600,
              x_refresh_token_expires_in: 86400
            })
          }
          if (Str.includes("/tokens/revoke")(request.url)) {
            calls.push("revoke")
            return new Response("", { status: 200 })
          }
          calls.push("failed-read")
          return Response.json(
            { Fault: { Error: [{ code: "123", Message: "synthetic-private-payload" }] } },
            { status: 400 }
          )
        })
      )
      const context = yield* Layer.build(httpLayer)
      const result = yield* sandboxScenario({ config, consent, report: () => Effect.void }).pipe(
        Effect.provideContext(context),
        Effect.flip
      )
      expect(calls).toEqual(["failed-read", "revoke"])
      expect(result.message).not.toContain("synthetic-private-payload")
    })
  )
})

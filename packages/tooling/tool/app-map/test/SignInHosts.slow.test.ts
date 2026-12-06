/**
 * A sign-in that crosses to a second host by redirect, then a token refresh on that host after landing. Redirects and
 * the sign-in host's other requests pass only while the person signs in; nothing on that host is recorded.
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { installCaptureHttp } from "../src/CaptureHttp.task.ts"
import type { CaptureRefusal } from "../src/CaptureRefusals.task.ts"
import { recordNetwork } from "../src/Har.task.ts"
import { makeSessionPace } from "../src/SessionPace.task.ts"
import { Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const archive = S.fromJsonString(
  S.Struct({ log: S.Struct({ entries: S.Array(S.Struct({ request: S.Struct({ url: S.String }) })) }) })
)
const cookie: {
  (value: string): (header: string | undefined) => boolean
  (header: string | undefined, value: string): boolean
} = dual(2, (header: string | undefined, value: string): boolean => Str.includes(header ?? "", value))

layer(NodeServices.layer)("sign-in hosts", (it) => {
  it.effect(
    "allows sign-in redirects across hosts only until landing, then only the auth host's call rule",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const authSeen: Array<string> = []
      // The servers open before the browser so that the browser, and every connection it holds, closes first: a
      // server's close waits for its open connections.
      // Each server learns the other's address before the browser sends anything.
      const origins = { app: "", auth: "" }
      const app = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((request) => {
            if (request.url === "/start") return HttpServerResponse.redirect(origins.auth + "/authorize")
            if (request.url === "/callback")
              return HttpServerResponse.redirect("/home", {
                headers: { "set-cookie": "app_session=ready; Path=/; HttpOnly" }
              })
            if (request.url === "/bounce") return HttpServerResponse.redirect("/home")
            return cookie(request.headers.cookie, "app_session=ready")
              ? HttpServerResponse.html("<main>Fixture home</main>")
              : HttpServerResponse.html("<p>Signed out</p>")
          })
        )
      )
      const auth = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((request) => {
            authSeen.push(request.method + " " + request.url)
            if (request.url === "/authorize")
              return HttpServerResponse.redirect(origins.app + "/callback", {
                headers: { "set-cookie": "auth_session=ready; Path=/; HttpOnly" }
              })
            if (request.url === "/oauth/token" && request.method === "POST")
              return HttpServerResponse.text('{"token":"fresh"}', {
                contentType: "application/json",
                status: cookie(request.headers.cookie, "auth_session=ready") ? 200 : 401
              })
            return HttpServerResponse.html("<p>Auth page</p>")
          })
        )
      )
      origins.app = app
      origins.auth = auth
      const { context } = yield* fixtureBrowser({ offline: true })
      const appHost = new URL(app).host
      const authHost = new URL(auth).host
      const target = yield* S.decodeEffect(Target)({
        id: "sign-in-fixture",
        hosts: [appHost, authHost],
        apiHost: appHost,
        graphqlPaths: [],
        denyPaths: [],
        rules: [
          {
            address: Target.address.cases.Http.make({ method: "POST", route: "/oauth/token", host: authHost }),
            action: Target.action.cases.Call.make({ effect: "Write" }),
            fields: [],
            idFields: []
          }
        ],
        pace: { requestsPerMinute: 60, actionIntervalMs: 1000 },
        capture: {
          session: {
            startUrl: app + "/start",
            landingUrl: app + "/home",
            signedInSelector: "main",
            landingSurface: "Fixture home",
            signInHosts: [authHost]
          },
          recordHosts: [appHost],
          denyRoutes: [],
          denyDialogs: [],
          maskFields: []
        },
        components: [],
        secrets: [],
        folders: { raw: "~/data-home/app-map/fixture", lock: "~/data-home/app-map/fixture/lock", map: "~/map" }
      })
      const refusals: Array<[string, string]> = []
      let signingIn = false
      // A listed write is held until recording: the token refresh below is sent while the session records.
      let recording = false
      yield* installCaptureHttp({
        context,
        target,
        pace: yield* makeSessionPace(target),
        mayWrite: () => recording,
        signingIn: () => signingIn,
        onRefusal: ({ key, reason }: CaptureRefusal): void => {
          refusals.push([key, reason])
        },
        stop: () => undefined
      })
      // The refused attempt has a page of its own: its error page may still be loading and would interrupt a later visit.
      const refusedPage = yield* Effect.promise(() => context.newPage())
      const early = yield* Effect.tryPromise({
        try: () => refusedPage.goto(app + "/start"),
        catch: () => "refused"
      }).pipe(
        Effect.as("opened"),
        Effect.orElseSucceed(() => "refused")
      )
      expect(early).toBe("refused")
      expect(authSeen).toEqual([])
      yield* Effect.promise(() => refusedPage.close())

      const page = yield* Effect.promise(() => context.newPage())
      signingIn = true
      yield* Effect.promise(() => page.goto(app + "/start"))
      yield* Effect.promise(() => page.getByText("Fixture home", { exact: true }).waitFor({ timeout: 8000 }))
      signingIn = false
      expect(authSeen).toEqual(["GET /authorize"])

      const manifest = yield* recordNetwork({
        context,
        target,
        targetDirectory: homedir(),
        during: Effect.fnUntraced(function* (attach): Effect.fn.Return<void, string> {
          recording = true
          yield* attach(page)
          yield* Effect.promise(() => page.goto(auth + "/me"))
          const calls = yield* Effect.promise(() =>
            page.evaluate(`(() => {
              const post = (route) =>
                fetch(route, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
              return Promise.all([
                post("/oauth/token").then((reply) => reply.status, () => "refused"),
                post("/oauth/revoke").then((reply) => reply.status, () => "refused")
              ])
            })()`)
          )
          expect(calls).toEqual([200, "refused"])
          yield* Effect.promise(() => page.goto(app + "/home"))
          const bounce = yield* Effect.promise(() =>
            page.evaluate<string>(`fetch("/bounce").then(() => "followed", () => "refused")`)
          )
          expect(bounce).toBe("refused")
        })
      })

      // The browser's own favicon read is held and judged like any other read, which Playwright's route never saw.
      expect(A.filter(authSeen, (seen) => seen !== "GET /favicon.ico")).toEqual([
        "GET /authorize",
        "GET /me",
        "POST /oauth/token"
      ])
      expect(refusals).toContainEqual(["HTTP", "Unlisted HTTP request"])
      expect(refusals).toContainEqual(["HTTP", "Unsupported HTTP response routing or stream"])
      const [har] = manifest.files
      assertTrue(har !== undefined)
      const saved = yield* fs.readFileString(har.path).pipe(Effect.flatMap(S.decodeEffect(archive)))
      const urls = A.map(saved.log.entries, (entry) => entry.request.url)
      expect(urls).toContain(app + "/home")
      expect(A.filter(urls, (url) => new URL(url).host === authHost)).toEqual([])
    }, Effect.scoped),
    { timeout: 20000 }
  )
})

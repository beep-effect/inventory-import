/**
 * A sign-in that crosses to a second host by redirect, then a token refresh on that host after landing. While the
 * person signs in, the sign-in host gets redirects, reads and its listed sign-in call only: an unlisted post and the
 * listed token write are held. Nothing on that host is recorded.
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { withStatics } from "@beep/schema/SchemaUtils"

import { installCaptureHttp } from "../src/CaptureHttp.task.ts"
import type { CaptureRefusal } from "../src/CaptureRefusals.task.ts"
import { recordNetwork } from "../src/Har.task.ts"
import { makeSessionPace } from "../src/SessionPace.task.ts"
import { Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"
import { wallClock } from "./fixtures/WallClock.fixture.ts"

const archive = S.fromJsonString(
  S.Struct({ log: S.Struct({ entries: S.Array(S.Struct({ request: S.Struct({ url: S.String }) })) }) })
).pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) })))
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
      const assets: string[] = []
      const preflight: string[] = []
      // The servers open before the browser so that the browser, and every connection it holds, closes first: a
      // server's close waits for its open connections.
      // Each server learns the other's address before the browser sends anything.
      const origins = { app: "", auth: "" }
      const app = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((request) => {
            if (request.url === "/fixture-icon.ico" || request.url === "/receipt.txt") {
              assets.push(request.url)
              return HttpServerResponse.text("fixture")
            }
            if (request.url === "/start") return HttpServerResponse.redirect(origins.auth + "/authorize")
            if (request.url === "/callback")
              return HttpServerResponse.redirect("/home", {
                headers: R.singleton("set-cookie", "app_session=ready; Path=/; HttpOnly")
              })
            if (request.url === "/bounce") return HttpServerResponse.redirect("/home")
            if (request.url === "/away") return HttpServerResponse.redirect("https://elsewhere.invalid/home")
            return cookie(request.headers.cookie, "app_session=ready")
              ? HttpServerResponse.html("<main>Fixture home</main>")
              : HttpServerResponse.html("<p>Signed out</p>")
          })
        )
      )
      const auth = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((request) => {
            if (request.url === "/cors") {
              preflight.push(request.method)
              return HttpServerResponse.text("fixture", {
                headers: {
                  "access-control-allow-origin": origins.app,
                  "access-control-allow-methods": "GET",
                  "access-control-allow-headers": "content-type"
                }
              })
            }
            authSeen.push(request.method + " " + request.url)
            if (request.url === "/authorize")
              return HttpServerResponse.redirect(origins.app + "/callback", {
                headers: R.singleton("set-cookie", "auth_session=ready; Path=/; HttpOnly")
              })
            if (request.url === "/oauth/sign-in" && request.method === "POST")
              return HttpServerResponse.text("{}", { contentType: "application/json" })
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
      const { context } = yield* fixtureBrowser({ offline: true, ownerTransport: true })
      const appHost = new URL(app).host
      const authHost = new URL(auth).host
      const target = yield* Target.decodeEffect({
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
          },
          {
            address: Target.address.cases.Http.make({ method: "POST", route: "/oauth/sign-in", host: authHost }),
            action: Target.action.cases.Call.make({ effect: "SignIn" }),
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
      // Outside sign-in a read follows a redirect only to one of the target's hosts: one off the target is refused.
      const refusedPage = yield* Effect.promise(() => context.newPage())
      const early = yield* Effect.tryPromise({
        try: () => refusedPage.goto(app + "/away"),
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
      const cors = yield* Effect.promise(() =>
        page.evaluate(
          `fetch("${auth}/cors",{headers:{"content-type":"application/json"}}).then(response=>response.text())`
        )
      )
      expect(cors).toBe("fixture")
      expect(preflight).toEqual(["OPTIONS", "GET"])
      yield* Effect.promise(() =>
        page.evaluate(`(() => {
        const link = document.createElement("link")
        link.rel = "icon"
        link.href = "/fixture-icon.ico"
        document.head.append(link)
        const download = document.createElement("a")
        download.download = "receipt.txt"
        download.href = "/receipt.txt"
        download.textContent = "Receipt"
        document.body.append(download)
      })()`)
      )
      const received = yield* Effect.promise(() => page.waitForEvent("download", { timeout: 4000 })).pipe(
        Effect.forkChild
      )
      yield* Effect.promise(() => page.getByText("Receipt", { exact: true }).click())
      const download = yield* Fiber.join(received)
      expect(download.suggestedFilename()).toBe("receipt.txt")
      const failure = yield* Effect.promise(() => download.failure())
      expect(failure).toBeNull()
      expect(assets).toContain("/receipt.txt")
      // The "Reads and SignIn rules only" choice: still signing in, a page on the auth host reads, sends the
      // listed sign-in call, and has an unlisted post and the listed token write held.
      yield* Effect.promise(() => page.goto(auth + "/me"))
      const signingInCalls = yield* Effect.promise(() =>
        page.evaluate(`(() => {
          const post = (route) =>
            fetch(route, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })
              .then((reply) => reply.status, () => "refused")
          return Promise.all([post("/oauth/sign-in"), post("/oauth/revoke"), post("/oauth/token")])
        })()`)
      )
      expect(signingInCalls).toEqual([200, "refused", "refused"])
      yield* Effect.promise(() => page.goto(app + "/home"))
      signingIn = false
      expect(A.filter(authSeen, (seen) => seen !== "GET /favicon.ico")).toEqual([
        "GET /authorize",
        "GET /me",
        "POST /oauth/sign-in"
      ])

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
          // After landing a read follows a redirect to one of the target's hosts, and no other.
          const bounces = yield* Effect.promise(() =>
            page.evaluate(`Promise.all(["/bounce", "/away"].map((route) =>
              fetch(route).then(() => "followed", () => "refused")))`)
          )
          expect(bounces).toEqual(["followed", "refused"])
        })
      })

      // The browser's own favicon read is held and judged like any other read, which Playwright's route never saw.
      expect(A.filter(authSeen, (seen) => seen !== "GET /favicon.ico")).toEqual([
        "GET /authorize",
        "GET /me",
        "POST /oauth/sign-in",
        "GET /me",
        "POST /oauth/token"
      ])
      expect(assets).toContain("/fixture-icon.ico")
      expect(refusals).toContainEqual(["HTTP", "Unlisted HTTP request"])
      expect(refusals).toContainEqual(["HTTP", "Unsupported HTTP response routing or stream"])
      const [har] = manifest.files
      assertTrue(har !== undefined)
      const saved = yield* fs.readFileString(har.path).pipe(Effect.flatMap(archive.decodeEffect))
      const urls = A.map(saved.log.entries, (entry) => entry.request.url)
      expect(urls).toContain(app + "/home")
      expect(A.filter(urls, (url) => new URL(url).host === authHost)).toEqual([])
    }, Effect.scoped),
    { timeout: 20000 }
  )

  it.effect(
    "cancels a read still in its transport when the browser may release nothing more, so the server never finishes it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
    > {
      const arrived = yield* Deferred.make<void>()
      const finish = yield* Deferred.make<void>()
      const answered: Array<string> = []
      const app = yield* originFor(
        Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          if (request.url !== "/slow") return HttpServerResponse.html("<p>Sign in</p>")
          yield* Deferred.succeed(arrived, undefined)
          // Interruptible: a transport the browser's handler cancels closes the connection, and the read never ends.
          yield* finish.pipe(Deferred.await, Effect.interruptible)
          answered.push("slow")
          return HttpServerResponse.text("{}", { contentType: "application/json" })
        })
      )
      const { context } = yield* fixtureBrowser({ offline: true })
      const host = new URL(app).host
      const target = yield* S.decodeEffect(Target)({
        id: "in-flight-fixture",
        hosts: [host],
        apiHost: host,
        graphqlPaths: [],
        denyPaths: [],
        rules: [],
        pace: { requestsPerMinute: 60, actionIntervalMs: 1000 },
        capture: { recordHosts: [host], denyRoutes: [], denyDialogs: [], maskFields: [] },
        components: [],
        secrets: [],
        folders: { raw: "~/data-home/app-map/fixture", lock: "~/data-home/app-map/fixture/lock", map: "~/map" }
      })
      // The sign-in browser's landing check, as capture signals it.
      const landedScope = yield* Scope.make()
      const landed = yield* Effect.abortSignal.pipe(Scope.provide(landedScope))
      yield* installCaptureHttp({
        context,
        target,
        pace: yield* makeSessionPace(target),
        mayWrite: () => false,
        signingIn: () => true,
        onRefusal: () => undefined,
        stop: () => undefined,
        released: landed
      })
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(app + "/"))
      const reading = yield* Effect.forkChild(
        Effect.promise(() =>
          page.evaluate<number | string>(`fetch("/slow").then((reply) => reply.status, () => "blocked")`)
        )
      )
      // The read is on the server, inside capture's transport, when the landing check passes.
      yield* Deferred.await(arrived)
      yield* Scope.close(landedScope, Exit.void)
      yield* wallClock(300)
      yield* Deferred.succeed(finish, undefined)
      const said = yield* Fiber.join(reading)
      yield* wallClock(300)
      expect(said).toBe("blocked")
      expect(answered).toEqual([])
    }, Effect.scoped),
    { timeout: 20000 }
  )

  // An outside identity provider's own sign-in posts a form with headers of its own and repeated keys: all of it passes
  // while the person signs in, and none after. Then the auth host's refresh, a form with a key in its query, passes
  // under its rule.
  it.effect(
    "sends an identity host anything while the person signs in and nothing after, and a listed form call after landing",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
    > {
      const seen: Array<string> = []
      const server = (name: string) =>
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.flatMap((request) =>
            request.text.pipe(
              Effect.orElseSucceed(() => ""),
              Effect.map((body) => {
                const said = [name, request.method, request.url, body, request.headers["x-same-domain"] ?? ""]
                seen.push(Str.trim(A.join(said, " ")))
                return HttpServerResponse.text("{}", { contentType: "application/json" })
              })
            )
          )
        )
      const idp = yield* originFor(server("idp"))
      const auth = yield* originFor(server("auth"))
      const { context } = yield* fixtureBrowser({ offline: true })
      const authHost = new URL(auth).host
      const target = yield* Target.decodeEffect({
        id: "identity-fixture",
        hosts: [authHost],
        apiHost: authHost,
        graphqlPaths: [],
        denyPaths: [],
        rules: [
          {
            address: Target.address.cases.Http.make({ method: "POST", route: "/v1/tokens", host: authHost }),
            action: Target.action.cases.Call.make({ effect: "Read" }),
            fields: ["body.org", "query.v"],
            idFields: []
          }
        ],
        pace: { requestsPerMinute: 60, actionIntervalMs: 1000 },
        capture: {
          session: {
            startUrl: auth + "/start",
            landingUrl: auth + "/home",
            signedInSelector: "main",
            landingSurface: "Fixture home",
            identityHosts: [new URL(idp).host]
          },
          recordHosts: [authHost],
          denyRoutes: [],
          denyDialogs: [],
          maskFields: []
        },
        components: [],
        secrets: [],
        folders: { raw: "~/data-home/app-map/fixture", lock: "~/data-home/app-map/fixture/lock", map: "~/map" }
      })
      let signingIn = false
      yield* installCaptureHttp({
        context,
        target,
        pace: yield* makeSessionPace(target),
        mayWrite: () => false,
        signingIn: () => signingIn,
        onRefusal: () => undefined,
        stop: () => undefined
      })
      const page = yield* Effect.promise(() => context.newPage())
      // Each body is a plain literal, so it is written into the page's script as it is.
      const send = (body: string) =>
        Effect.promise(() =>
          page.evaluate(
            `fetch("/signin/challenge?hl=en", { method: "POST", headers: { ` +
              `"content-type": "application/x-www-form-urlencoded", "x-same-domain": "1" }, body: "${body}" })` +
              `.then((reply) => reply.status, () => "refused")`
          )
        )
      signingIn = true
      yield* Effect.promise(() => page.goto(idp + "/signin"))
      const whileSigningIn = yield* send("f.req=a&continue=x&continue=y")
      expect(whileSigningIn).toBe(200)
      signingIn = false
      const afterLanding = yield* send("f.req=b")
      expect(afterLanding).toBe("refused")
      yield* Effect.promise(() => page.goto(auth + "/me"))
      // The auth host is the target's: its own header names are the standard set, so the refresh sends none of its own.
      const refresh = (route: string) =>
        Effect.promise(() =>
          page.evaluate(
            `fetch("${route}", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, ` +
              `body: "org=" }).then((reply) => reply.status, () => "refused")`
          )
        )
      const listed = yield* refresh("/v1/tokens?v=2")
      expect(listed).toBe(200)
      const unlisted = yield* refresh("/v1/tokens?w=2")
      expect(unlisted).toBe("refused")
      expect(A.filter(seen, (said) => !Str.includes(said, "favicon"))).toEqual([
        "idp GET /signin",
        "idp POST /signin/challenge?hl=en f.req=a&continue=x&continue=y 1",
        "auth GET /me",
        "auth POST /v1/tokens?v=2 org="
      ])
    }, Effect.scoped),
    { timeout: 20000 }
  )
})

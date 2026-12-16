/**
 * Check the recording boundary and the completed HAR with synthetic bodies and a local sign-in host.
 *
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Hex from "effect/encoding/Hex"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { withStatics } from "@beep/schema/SchemaUtils"

import { recordHar } from "../src/Har.task.ts"
import { Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const HarFromJson = S.fromJsonString(
  S.Struct({
    log: S.Struct({ entries: S.Array(S.Struct({ request: S.Struct({ url: S.String }) })) })
  })
).pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) })))

// A hung browser call fails with the name of its step, not the test's bare timeout.
const step =
  (name: string) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E | string, R> =>
    effect.pipe(
      Effect.timeoutOrElse({ duration: "20 seconds", orElse: () => Effect.fail("Har fixture step hung: " + name) })
    )

layer(NodeServices.layer)("post-sign-in recording", (it) => {
  it.effect(
    "keeps the ordinary read and excludes each side of the sign-in exchange",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      HttpServerError.ServeError | string | ReadonlyArray<string> | PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const home = homedir()
      // The servers open before the browser so that the browser, and every connection it or its request client holds,
      // closes first: a server's close waits for its open connections.
      const auth = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((req) =>
            HttpServerResponse.html(
              req.method === "POST"
                ? "<p>private-response-marker</p>"
                : '<form method="post"><label>Value<input name="value"></label><button>Continue</button></form>'
            )
          )
        )
      )
      const app = yield* originFor(
        HttpServerRequest.HttpServerRequest.pipe(
          Effect.map((req) =>
            HttpServerResponse.text(
              req.url === "/before"
                ? "before-recording-marker"
                : req.url === "/sensitive/page"
                  ? "private-route-marker"
                  : "retained-fixture-response"
            )
          )
        )
      )
      const { raw, context } = yield* fixtureBrowser().pipe(step("open browser"))
      const target = Target.make({
        id: "har-fixture",
        hosts: [new URL(app).host, new URL(auth).host],
        apiHost: new URL(app).host,
        graphqlPaths: [],
        denyPaths: [],
        rules: [],
        pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
        capture: { recordHosts: [new URL(app).host], denyRoutes: ["/sensitive"], denyDialogs: [], maskFields: [] },
        components: [],
        secrets: [],
        folders: { raw, lock: paths.join(raw, "lock"), map: paths.join(raw, "map") }
      })
      const services = yield* Effect.context<never>()
      yield* step("route")(
        Effect.promise(() =>
          context.route("**/*", (route) =>
            Effect.runPromiseWith(services)(
              A.contains(target.hosts, new URL(route.request().url()).host)
                ? Effect.promise(() => route.continue())
                : Effect.promise(() => route.abort("blockedbyclient"))
            )
          )
        )
      )
      const page = yield* step("new page")(Effect.promise(() => context.newPage()))
      yield* step("goto before")(Effect.promise(() => page.goto(app + "/before")))
      const during = Effect.gen(function* () {
        yield* step("goto auth")(Effect.promise(() => page.goto(auth)))
        yield* step("fill")(Effect.promise(() => page.getByLabel("Value").fill("private-request-marker")))
        yield* step("click")(Effect.promise(() => page.getByRole("button", { name: "Continue" }).click()))
        yield* step("wait response")(Effect.promise(() => page.getByText("private-response-marker").waitFor()))
        yield* step("goto sensitive")(Effect.promise(() => page.goto(app + "/sensitive/page")))
        yield* step("outbound request")(
          Effect.acquireUseRelease(
            Effect.promise(() => context.request.get(app + "/sensitive/outbound", { maxRedirects: 0, timeout: 5000 })),
            (reply) => Effect.promise(() => reply.text()),
            (reply) => Effect.promise(() => reply.dispose())
          )
        )
        yield* step("goto after")(Effect.promise(() => page.goto(app + "/after")))
      })
      const manifest = yield* recordHar({ context, target, targetDirectory: home, during }).pipe(step("record"))
      const stoppedRoot = paths.join(raw, "stopped")
      const stopped = Target.make(Struct.assign(target, { folders: { ...target.folders, raw: stoppedRoot } }))
      const stoppedResult = yield* Effect.result(
        recordHar({
          context,
          target: stopped,
          targetDirectory: home,
          during: Effect.fail("fixture stopped")
        }).pipe(step("stopped record"))
      )
      expect(stoppedResult).toEqual(Result.fail("fixture stopped"))
      const [run] = yield* fs.readDirectory(stoppedRoot)
      assertTrue(run !== undefined)
      const incomplete = yield* fs.readDirectory(paths.join(stoppedRoot, run))
      expect(A.sort(incomplete, Order.String)).toEqual(["incomplete-outbound.har", "incomplete.har"])
      expect(manifest.target).toBe(target.id)
      expect(manifest.files).toHaveLength(1)
      const [entry] = manifest.files
      assertTrue(entry !== undefined)
      const saved = yield* fs.readFileString(entry.path)
      const digest = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(saved)))
      expect(Hex.encode(new Uint8Array(digest))).toBe(entry.sha256)
      const decoded = yield* HarFromJson.decodeEffect(saved)
      const urls = A.map(decoded.log.entries, (entry) => entry.request.url)
      expect(urls).toContain(app + "/after")
      expect(urls).not.toContain(app + "/before")
      expect(urls).not.toContain(app + "/sensitive/page")
      expect(urls).not.toContain(app + "/sensitive/outbound")
      expect(A.some(urls, (url) => new URL(url).origin === auth)).toBe(false)
      expect(Str.includes(saved, "retained-fixture-response")).toBe(true)
      for (const marker of [
        "before-recording-marker",
        "private-request-marker",
        "private-response-marker",
        "private-route-marker"
      ]) {
        expect(Str.includes(saved, marker)).toBe(false)
      }
    }, Effect.scoped)
  )
})

/**
 * Check the recording boundary and the completed HAR with synthetic bodies and a local sign-in host.
 *
 * @packageDocumentation
 */

import { createHash } from "node:crypto"
import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { recordHar } from "../src/Har.task.ts"
import { Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const har = S.fromJsonString(
  S.Struct({
    log: S.Struct({ entries: S.Array(S.Struct({ request: S.Struct({ url: S.String }) })) })
  })
)

layer(NodeServices.layer)("post-sign-in recording", (it) => {
  it.effect(
    "keeps the ordinary read and excludes each side of the sign-in exchange",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Error | string | ReadonlyArray<string> | PlatformError.PlatformError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const home = homedir()
      const { raw, context } = yield* fixtureBrowser()
      const auth = yield* originFor((req, res) => {
        res.writeHead(200, { "Content-Type": "text/html" })
        res.end(
          req.method === "POST"
            ? "<p>private-response-marker</p>"
            : '<form method="post"><label>Value<input name="value"></label><button>Continue</button></form>'
        )
      })
      const app = yield* originFor((req, res) => {
        res.writeHead(200, { "Content-Type": "text/plain" })
        res.end(
          req.url === "/before"
            ? "before-recording-marker"
            : req.url === "/sensitive/page"
              ? "private-route-marker"
              : "retained-fixture-response"
        )
      })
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
      const page = yield* Effect.tryPromise(async () => {
        await context.route("**/*", (route) =>
          A.contains(target.hosts, new URL(route.request().url()).host)
            ? route.continue()
            : route.abort("blockedbyclient")
        )
        const opened = await context.newPage()
        await opened.goto(app + "/before")
        return opened
      })
      const during = Effect.tryPromise(async () => {
        await page.goto(auth)
        await page.getByLabel("Value").fill("private-request-marker")
        await page.getByRole("button", { name: "Continue" }).click()
        await page.getByText("private-response-marker").waitFor()
        await page.goto(app + "/sensitive/page")
        await page.goto(app + "/after")
      })
      const manifest = yield* recordHar({ context, target, targetDirectory: home, during })
      const stoppedRoot = paths.join(raw, "stopped")
      const stopped = Target.make({ ...target, folders: { ...target.folders, raw: stoppedRoot } })
      expect(
        yield* Effect.result(
          recordHar({
            context,
            target: stopped,
            targetDirectory: home,
            during: Effect.fail("fixture stopped")
          })
        )
      ).toEqual(Result.fail("fixture stopped"))
      const [run] = yield* fs.readDirectory(stoppedRoot)
      assertTrue(run !== undefined)
      expect(yield* fs.readDirectory(paths.join(stoppedRoot, run))).toEqual(["incomplete.har"])
      expect(manifest.target).toBe(target.id)
      expect(manifest.files).toHaveLength(1)
      const [entry] = manifest.files
      assertTrue(entry !== undefined)
      const saved = yield* fs.readFileString(entry.path)
      expect(createHash("sha256").update(saved).digest("hex")).toBe(entry.sha256)
      const decoded = yield* S.decodeEffect(har)(saved)
      const urls = A.map(decoded.log.entries, (entry) => entry.request.url)
      expect(urls).toContain(app + "/after")
      expect(urls).not.toContain(app + "/before")
      expect(urls).not.toContain(app + "/sensitive/page")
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

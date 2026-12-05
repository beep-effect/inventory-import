/**
 * Compare one permitted create at the server, in the guarded browser, on disk and in the saved HTTP archive.
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { APIResponse, Route } from "playwright-core"

import { GuardRequest } from "../src/Guard.schema.ts"
import { recordNetwork } from "../src/Har.task.ts"
import type { RecordJournalError } from "../src/RecordJournal.service.ts"
import { RecordJournal } from "../src/RecordJournal.service.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { RecordList, Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const screen = HttpServerResponse.html(`<button>Create</button><output></output><script>
  document.querySelector("button").onclick = async () => {
    const response = await fetch("/items", { method: "POST", headers: {"content-type":"application/json"},
      body: JSON.stringify({name:"draft"}) })
    document.querySelector("output").textContent = response.status + " " + await response.text()
  }
</script>`)
const entries = S.fromJsonString(
  S.Struct({
    log: S.Struct({
      entries: S.Array(
        S.Struct({
          request: S.Struct({ method: S.String, url: S.String, postData: S.optionalKey(S.Struct({ text: S.String })) }),
          response: S.Struct({ status: S.Int, content: S.Struct({ text: S.optionalKey(S.String) }) })
        })
      )
    })
  })
)
const receipt = S.fromJsonString(S.Struct({ id: S.String, version: S.String }))
const createBody = S.fromJsonString(S.Struct({ name: S.String }))
const recordJson = S.fromJsonString(RecordList)

layer(NodeServices.layer)("guard-sent HTTP evidence", (it) => {
  it.effect(
    "records the transmitted create and its reply exactly once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | string
      | ReadonlyArray<string>
      | PlatformError.PlatformError
      | HttpServerError.ServeError
      | RecordJournalError
      | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const { context, raw } = yield* fixtureBrowser()
      const journalPath = paths.join(raw, "records.json")
      const ledger: Array<{ readonly body: string; readonly reply: string; readonly pending: RecordList }> = []
      const app = yield* originFor(
        Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          if (request.url === "/" && request.method === "GET") return screen
          if (request.url !== "/items" || request.method !== "POST") return HttpServerResponse.empty({ status: 404 })
          const body = yield* request.text
          const pending = yield* fs.readFileString(journalPath).pipe(Effect.flatMap(S.decodeEffect(recordJson)))
          const reply = yield* S.encodeEffect(receipt)({ id: "item-" + (ledger.length + 1), version: "1" })
          ledger.push({ body, reply, pending })
          return HttpServerResponse.text(reply, { status: 201, contentType: "application/json" })
        }).pipe(Effect.orDie)
      )
      const host = new URL(app).host
      const action = Target.action.cases.Create.make({ nameField: "body.name" })
      const target = Target.make({
        id: "write-fixture",
        hosts: [host],
        apiHost: host,
        prefix: "Fixture1-",
        graphqlPaths: [],
        denyPaths: [],
        rules: [
          {
            action,
            address: Target.address.cases.Http.make({ method: "POST", route: "/items" }),
            fields: ["body.name"],
            idFields: []
          }
        ],
        pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
        capture: { recordHosts: [host], denyRoutes: [], denyDialogs: [], maskFields: [] },
        components: [],
        secrets: [],
        folders: { raw, records: journalPath, lock: paths.join(raw, "lock"), map: paths.join(raw, "map") }
      })
      const services = yield* Layer.build(RecordJournal.layer(target))
      const journal = yield* RecordJournal.pipe(Effect.provideContext(services))
      const runtime = yield* Effect.context<never>()
      const create = Effect.fnUntraced(function* (
        route: Route
      ): Effect.fn.Return<void, RecordJournalError | string | S.SchemaError> {
        const request = route.request()
        const headers = yield* Effect.promise(() => request.allHeaders())
        let responseBody = ""
        yield* journal.write({
          requestId: "create-1",
          operation: "Create item",
          action,
          ids: [],
          prepare: ({ records, name }) => {
            const body = S.encodeResult(createBody)({ name: name ?? "" }).pipe(Result.getOrElse(() => ""))
            const decision = guard({
              target,
              records,
              req: GuardRequest.make({
                url: request.url(),
                method: request.method(),
                headers,
                body,
                socket: false,
                apiRequestsLastMinute: 1
              })
            })
            const send = Effect.acquireUseRelease(
              Effect.sync(() => console.warn("PROBE route.fetch")).pipe(
                Effect.andThen(
                  Effect.promise(() => route.fetch({ postData: body, timeout: 5000, maxRedirects: 0, maxRetries: 0 }))
                ),
                Effect.tap((response) => Effect.sync(() => console.warn("PROBE fetched " + response.status())))
              ),
              Effect.fnUntraced(function* (
                response: APIResponse
              ): Effect.fn.Return<
                ReadonlyArray<{ readonly id: string; readonly version: string }>,
                string | S.SchemaError
              > {
                if (response.status() !== 201) return yield* Effect.fail("Unconfirmed fixture create")
                responseBody = yield* Effect.promise(() => response.text())
                return [yield* S.decodeEffect(receipt)(responseBody)]
              }),
              (response) =>
                Effect.sync(() => console.warn("PROBE dispose")).pipe(
                  Effect.andThen(Effect.promise(() => response.dispose())),
                  Effect.tap(() => Effect.sync(() => console.warn("PROBE disposed")))
                )
            )
            return { decision, send }
          }
        })
        yield* Effect.sync(() => console.warn("PROBE fulfil " + responseBody))
        yield* Effect.promise(() => route.fulfill({ status: 201, contentType: "application/json", body: responseBody }))
      })
      const routeWrite = (route: Route): Effect.Effect<void> => {
        const req = route.request()
        if (req.url() === app + "/" && req.method() === "GET") return Effect.promise(() => route.continue())
        if (req.url() === app + "/items" && req.method() === "POST" && req.postData() === '{"name":"draft"}')
          return create(route).pipe(Effect.catchCause(() => Effect.promise(() => route.abort("failed"))))
        return Effect.promise(() => route.abort("blockedbyclient"))
      }
      yield* Effect.promise(() => context.route("**/*", (route) => Effect.runPromiseWith(runtime)(routeWrite(route))))
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.sync(() => console.warn("PROBE record"))
      const manifest = yield* recordNetwork({
        context,
        target,
        targetDirectory: homedir(),
        during: Effect.fnUntraced(function* (attach): Effect.fn.Return<void, string> {
          yield* attach(page)
          yield* Effect.sync(() => console.warn("PROBE goto"))
          yield* Effect.promise(() => page.goto(app))
          yield* Effect.sync(() => console.warn("PROBE click"))
          yield* Effect.promise(() => page.getByRole("button", { name: "Create" }).click())
          yield* Effect.sync(() => console.warn("PROBE wait text"))
          yield* Effect.promise(() =>
            page.getByText('201 {"id":"item-1","version":"1"}', { exact: true }).waitFor({ timeout: 8000 })
          )
        })
      })
      yield* Effect.sync(() => console.warn("PROBE recorded"))
      expect(ledger).toHaveLength(1)
      const [accepted] = ledger
      assertTrue(accepted !== undefined)
      const { name } = yield* S.decodeEffect(createBody)(accepted.body)
      expect(name).toMatch(/^Fixture1-[a-f0-9-]{36}$/)
      expect(accepted.pending.entries).toEqual([
        RecordList.entry.cases.Pending.make({ requestId: "create-1", operation: "Create item", ids: [], name })
      ])
      const disk = yield* fs.readFileString(journalPath).pipe(Effect.flatMap(S.decodeEffect(recordJson)))
      expect(disk.entries).toEqual([
        ...accepted.pending.entries,
        RecordList.entry.cases.Confirmed.make({
          requestId: "create-1",
          operation: "Create item",
          id: "item-1",
          version: "1"
        })
      ])
      const [har] = manifest.files
      assertTrue(har !== undefined)
      const saved = yield* fs.readFileString(har.path).pipe(Effect.flatMap(S.decodeEffect(entries)))
      const writes = A.filter(saved.log.entries, (entry) => entry.request.method === "POST")
      expect(writes).toHaveLength(1)
      expect(writes[0]).toMatchObject({
        request: { url: app + "/items", postData: { text: accepted.body } },
        response: { status: 201, content: { text: accepted.reply } }
      })
    }, Effect.scoped),
    { timeout: 15000 }
  )
})

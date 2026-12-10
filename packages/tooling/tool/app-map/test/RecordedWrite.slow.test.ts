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
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import * as G from "graphql"

import { withStatics } from "@beep/schema/SchemaUtils"

import { installCaptureHttp } from "../src/CaptureHttp.task.ts"
import type { CaptureRefusal } from "../src/CaptureRefusals.task.ts"
import { recordNetwork } from "../src/Har.task.ts"
import type { RecordJournalError } from "../src/RecordJournal.service.ts"
import { RecordJournal } from "../src/RecordJournal.service.ts"
import { makeSessionPace } from "../src/SessionPace.task.ts"
import { RecordList, Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const screen = HttpServerResponse.html(`<button>Create</button><output></output><script>
  document.querySelector("button").onclick = async () => {
    const response = await fetch("/items", { method: "POST", headers: {"content-type":"application/json"},
      body: JSON.stringify({name:"draft"}) })
    document.querySelector("output").textContent = response.status + " " + await response.text()
  }
</script>`).pipe(HttpServerResponse.setHeader("set-cookie", "fixture_session=ready; Path=/; HttpOnly"))
const EntriesFromJson = S.fromJsonString(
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
).pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) })))
const ReceiptFromJson = S.fromJsonString(S.Struct({ id: S.String, version: S.String })).pipe(
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) }))
)
const CreateBodyFromJson = S.fromJsonString(S.Struct({ name: S.String })).pipe(
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)

layer(NodeServices.layer)("guard-sent HTTP evidence", (it) => {
  it.effect(
    "records the transmitted create and its reply exactly once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | HttpServerError.ServeError
      | string
      | ReadonlyArray<string>
      | PlatformError.PlatformError
      | S.SchemaError
      | RecordJournalError,
      FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const paths = yield* Path.Path
      const ledger: Array<{ readonly body: string; readonly reply: string; readonly pending: RecordList }> = []
      const seen: Array<string> = []
      const selections: Array<RecordList> = []
      const schema = G.buildSchema(
        "type Query { items: String } type Mutation { ping: String, create(name: String!): String }"
      )
      // The journal's path is known once the browser opens, after the servers; the handlers read it only on a request.
      const readPending = Effect.suspend(() => fs.readFileString(journalPath)).pipe(
        Effect.flatMap(RecordList.FromJson.decodeEffect)
      )
      const patchItem = Effect.gen(function* () {
        const pending = yield* readPending
        selections.push(pending)
        return HttpServerResponse.text('{"item":{"id":"item-1","version":2}}', { contentType: "application/json" })
      }).pipe(Effect.orDie)
      const createItem = Effect.fnUntraced(function* (
        request: HttpServerRequest.HttpServerRequest
      ): Effect.fn.Return<
        HttpServerResponse.HttpServerResponse,
        HttpServerError.HttpServerError | PlatformError.PlatformError | S.SchemaError
      > {
        const body = yield* request.text
        const pending = yield* readPending
        const reply = yield* ReceiptFromJson.encodeEffect({ id: "item-" + (ledger.length + 1), version: "1" })
        ledger.push({ body, reply, pending })
        if (ledger.length > 1) return HttpServerResponse.redirect("/landed", { status: 307 })
        return HttpServerResponse.text(reply, { status: 201, contentType: "application/json" })
      })
      // Each route by its method and path; anything else is not found.
      const routes: ReadonlyArray<
        readonly [
          string,
          (request: HttpServerRequest.HttpServerRequest) => Effect.Effect<HttpServerResponse.HttpServerResponse>
        ]
      > = [
        ["GET /", () => Effect.succeed(screen)],
        [
          "POST /graphql",
          (request) =>
            Effect.succeed(
              HttpServerResponse.text('{"data":{}}', {
                contentType: "application/json",
                status: request.headers.cookie === "fixture_session=ready" ? 200 : 401
              })
            )
        ],
        ["PATCH /items/item-1", () => patchItem],
        // A read redirected to a host the target does not list is refused.
        ["GET /redirect", () => Effect.succeed(HttpServerResponse.redirect("https://elsewhere.invalid/landed"))],
        ["POST /items", (request) => createItem(request).pipe(Effect.orDie)]
      ]
      const app = yield* originFor(
        Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          const key = request.method + " " + request.url
          seen.push(key)
          const route = A.findFirst(routes, ([name]) => name === key)
          if (O.isNone(route)) return HttpServerResponse.empty({ status: 404 })
          return yield* route.value[1](request)
        }).pipe(Effect.orDie)
      )
      // The servers open before the browser so that the browser, and every connection it or its request client holds,
      // closes first: a server's close waits for its open connections.
      const { context, raw } = yield* fixtureBrowser({ offline: true })
      const journalPath = paths.join(raw, "records.json")
      const host = new URL(app).host
      const action = Target.action.cases.Create.make({ nameField: "body.name" })
      const target = yield* Target.decodeEffect({
        id: "write-fixture",
        hosts: [host],
        apiHost: host,
        prefix: "Fixture1-",
        graphqlPaths: ["/graphql"],
        denyPaths: [],
        rules: [
          {
            action,
            address: Target.address.cases.Http.make({ method: "POST", route: "/items" }),
            fields: ["body.name"],
            idFields: [],
            httpRecordReply: { status: 201, id: "id", version: "version" }
          },
          {
            action: Target.action.cases.Update.make({ idField: "route.id" }),
            address: Target.address.cases.Http.make({ method: "PATCH", route: "/items/:id" }),
            fields: ["route.id", "body.label"],
            idFields: ["route.id"],
            httpRecordReply: { status: 200, id: "item.id", version: "item.version" }
          },
          {
            action: Target.action.cases.Call.make({ effect: "Read" }),
            address: Target.address.cases.Graphql.make({ field: "ping" }),
            fields: [],
            idFields: []
          },
          {
            action: Target.action.cases.Create.make({ nameField: "name" }),
            address: Target.address.cases.Graphql.make({ field: "create" }),
            fields: ["name"],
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
      let recording = false
      const refusals: Array<[string, string]> = []
      const stopped: Array<string> = []
      yield* Effect.promise(() => context.setOffline(true))
      const pace = yield* makeSessionPace(target)
      yield* installCaptureHttp({
        context,
        target,
        pace,
        journal,
        schema,
        mayWrite: () => recording,
        onRefusal: ({ key, reason }: CaptureRefusal): void => {
          refusals.push([key, reason])
        },
        stop: (reason) => stopped.push(reason)
      })
      yield* Effect.promise(() => context.setOffline(false))
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(app))
      const probe = yield* Effect.promise(() =>
        page.evaluate(`(() => {
            const post = (route, body) =>
              fetch(route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
            const check = (reply) => reply.text().then((text) => ({ status: reply.status, text }))
            return Promise.all([
              post("/graphql", { query: "{items}" }).then(check),
              post("/graphql", { query: "mutation {ping}" }).then(check),
              post("/graphql", { extensions: { persistedQuery: { version: 1, sha256Hash: "a".repeat(64) } } }).then(check),
              post("/graphql", { query: 'mutation {create(name:"draft")}' }).then(check),
              post("/items", { name: "before-recording" }).then(() => false, () => true),
              fetch("/redirect").then(() => false, () => true)
            ])
          })()`)
      )
      expect(probe).toEqual([
        { status: 200, text: '{"data":{}}' },
        { status: 200, text: '{"data":{}}' },
        { status: 200, text: expect.stringContaining("PERSISTED_QUERY_NOT_FOUND") },
        { status: 403, text: expect.stringContaining("FORBIDDEN") },
        true,
        true
      ])
      expect(A.filter(seen, (entry) => entry === "POST /graphql")).toHaveLength(2)
      expect(seen).not.toContain("GET /landed")
      expect(ledger).toHaveLength(0)
      // Before recording, a listed write is held whatever its action; the guard says so before it looks for a binding.
      expect(refusals).toContainEqual(["GraphQL", "A listed write is held until recording"])
      expect(refusals).toContainEqual(["HTTP", "Business writes require verified recording"])

      recording = true
      const manifest = yield* recordNetwork({
        context,
        target,
        targetDirectory: homedir(),
        during: Effect.fnUntraced(function* (attach): Effect.fn.Return<void, string> {
          yield* attach(page)
          yield* Effect.promise(() => page.getByRole("button", { name: "Create" }).click())
          yield* Effect.promise(() =>
            page.getByText('201 {"id":"item-1","version":"1"}', { exact: true }).waitFor({ timeout: 8000 })
          )
        })
      })
      expect(ledger).toHaveLength(1)
      const [accepted] = ledger
      assertTrue(accepted !== undefined)
      const { name } = yield* CreateBodyFromJson.decodeEffect(accepted.body)
      expect(name).toMatch(/^Fixture1-[a-f0-9-]{36}$/)
      const [pending] = accepted.pending.entries
      assertTrue(pending !== undefined)
      expect(accepted.pending.entries).toEqual([
        RecordList.entry.cases.Pending.make({ requestId: pending.requestId, operation: "POST /items", ids: [], name })
      ])
      const disk = yield* fs.readFileString(journalPath).pipe(Effect.flatMap(RecordList.FromJson.decodeEffect))
      expect(disk.entries).toEqual([
        ...accepted.pending.entries,
        RecordList.entry.cases.Confirmed.make({
          requestId: pending.requestId,
          operation: "POST /items",
          id: "item-1",
          version: "1"
        })
      ])
      const [har] = manifest.files
      assertTrue(har !== undefined)
      const saved = yield* fs.readFileString(har.path).pipe(Effect.flatMap(EntriesFromJson.decodeEffect))
      const writes = A.filter(saved.log.entries, (entry) => entry.request.method === "POST")
      expect(writes).toHaveLength(1)
      expect(writes[0]).toMatchObject({
        request: { url: app + "/items", postData: { text: accepted.body } },
        response: { status: 201, content: { text: accepted.reply } }
      })
      const updated = yield* Effect.promise(() =>
        page.evaluate<number>(`fetch("/items/item-1", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: '{"label":"renamed"}'
          }).then((response) => response.status)`)
      )
      expect(updated).toBe(200)
      expect(selections).toHaveLength(1)
      const selected = selections[0]?.entries[2]
      assertTrue(selected !== undefined)
      expect(selected).toEqual(
        RecordList.entry.cases.Pending.make({
          requestId: selected.requestId,
          operation: "PATCH /items/:id",
          ids: ["item-1"]
        })
      )
      const afterUpdate = yield* journal.read
      expect(afterUpdate.entries[3]).toEqual(
        RecordList.entry.cases.Confirmed.make({
          requestId: selected.requestId,
          operation: "PATCH /items/:id",
          id: "item-1",
          version: "2"
        })
      )

      const redirected = yield* Effect.promise(() =>
        page.evaluate<boolean>(`fetch("/items", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: '{"name":"another draft"}'
            }).then(() => false, () => true)`)
      )
      expect(redirected).toBe(true)
      expect(A.some(seen, (entry) => Str.endsWith(entry, " /landed"))).toBe(false)
      expect(ledger).toHaveLength(2)
      expect(stopped).toEqual(["Business write could not be confirmed"])
      const uncertain = yield* journal.read
      expect(uncertain.entries).toHaveLength(5)
      const last = uncertain.entries[4]
      assertTrue(last !== undefined && RecordList.entry.guards.Pending(last))
    }, Effect.scoped),
    { timeout: 15000 }
  )
})

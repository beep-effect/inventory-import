/**
 * Exercise the normal CLI door with synthetic evidence and an ephemeral viewer.
 *
 * @packageDocumentation
 */

import * as NodeHttpClient from "@effect/platform-node/NodeHttpClient"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, it, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as TestSchema from "effect/testing/TestSchema"

import { ViewerSpan } from "../src/Viewer.schema.ts"
import { viewerRoute } from "../src/Viewer.task.ts"
import { listPrivateModels } from "./support/ModelLines.fixture.ts"
import { listOwners } from "./support/OwnRun.fixture.ts"

const span = { spanId: "1", name: "Session", attributes: [] }
const viewerSpan = new TestSchema.Asserts(ViewerSpan)

it.effect("decodes decimal nanoseconds to the viewer's millisecond precision", () =>
  viewerSpan
    .decoding()
    .succeedEffect(
      { ...span, startTimeUnixNano: "1700000000123456789" },
      ViewerSpan.make({ ...span, startTimeUnixNano: DateTime.makeUnsafe(1_700_000_000_123) })
    )
)

it.effect("round-trips an epoch instant to the decimal nanosecond wire value", () =>
  viewerSpan.encoding().succeedEffect(ViewerSpan.make({ ...span, startTimeUnixNano: DateTime.makeUnsafe(0) }), {
    ...span,
    startTimeUnixNano: "0"
  })
)

it("rejects a nanosecond timestamp outside the UTC range", () => {
  assertNone(ViewerSpan.decodeOption({ ...span, startTimeUnixNano: "8640000000000001000000" }))
})

const viewerHost = "127.0.0.1:4100"
const viewerToken = "00000000-0000-4000-8000-000000000000"
const emptyTrace = '{"resourceSpans":[]}'

/** One request to the viewer's route, answered as the browser or the CLI would read it. */
const ask = (input: {
  readonly page: Ref.Ref<O.Option<string>>
  readonly method: "GET" | "POST"
  readonly path: string
  readonly headers: R.ReadonlyRecord<string, string>
  readonly body?: string
}) =>
  viewerRoute({ host: viewerHost, token: viewerToken, page: input.page }).pipe(
    Effect.provideService(
      HttpServerRequest.HttpServerRequest,
      HttpServerRequest.fromWeb(
        new Request(`http://${viewerHost}${input.path}`, {
          method: input.method,
          ...(input.body === undefined ? {} : { body: input.body })
        })
      ).modify({ headers: Headers.fromInput(input.headers) })
    ),
    Effect.map((response) => HttpServerResponse.toWeb(response))
  )

it.effect(
  "serves the page only after one trace arrives with the token, and answers every other request with a refusal",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const page = yield* Ref.make(O.none<string>())
    const pagePath = `/${viewerToken}`
    const local = { host: viewerHost }
    const authorized = { host: viewerHost, authorization: `Bearer ${viewerToken}` }
    const early = yield* ask({ page, method: "GET", path: pagePath, headers: local })
    expect(early.status).toBe(404)
    const unsigned = yield* ask({ page, method: "POST", path: "/v1/traces", headers: local, body: emptyTrace })
    expect(unsigned.status).toBe(404)
    const elsewhere = yield* ask({
      page,
      method: "POST",
      path: "/v1/traces",
      headers: { ...authorized, host: "elsewhere.invalid" },
      body: emptyTrace
    })
    expect(elsewhere.status).toBe(404)
    const malformed = yield* ask({ page, method: "POST", path: "/v1/traces", headers: authorized, body: "{}" })
    expect(malformed.status).toBe(400)
    const stillEmpty = yield* Ref.get(page)
    expect(stillEmpty).toEqual(O.none())
    const received = yield* ask({ page, method: "POST", path: "/v1/traces", headers: authorized, body: emptyTrace })
    expect(received.status).toBe(200)
    const acknowledged = yield* Effect.promise(() => received.text())
    expect(acknowledged).toBe("{}")
    const shown = yield* ask({ page, method: "GET", path: pagePath, headers: local })
    expect(shown.status).toBe(200)
    expect(shown.headers.get("cache-control")).toBe("no-store")
    const html = yield* Effect.promise(() => shown.text())
    expect(html).toContain("No session span was received.")
    const duplicate = yield* ask({ page, method: "POST", path: "/v1/traces", headers: authorized, body: emptyTrace })
    expect(duplicate.status).toBe(409)
    const kept = yield* ask({ page, method: "GET", path: pagePath, headers: local })
    const keptHtml = yield* Effect.promise(() => kept.text())
    expect(keptHtml).toBe(html)
    const root = yield* ask({ page, method: "GET", path: "/", headers: local })
    expect(root.status).toBe(404)
    const foreign = yield* ask({
      page,
      method: "GET",
      path: pagePath,
      headers: R.singleton("host", "elsewhere.invalid")
    })
    expect(foreign.status).toBe(404)
  })
)

const transcript = [
  '{"type":"user","sessionId":"viewer-fixture","timestamp":"2031-01-02T00:00:01Z","cwd":"/invented/widgets","message":{"content":"invented-prompt-body"}}',
  '{"type":"assistant","sessionId":"viewer-fixture","timestamp":"2031-01-02T00:00:02Z","cwd":"/invented/widgets","message":{"id":"m","model":"invented-model","usage":{"input_tokens":13,"output_tokens":7,"cache_read_input_tokens":0,"cache_creation_input_tokens":0},"content":[{"type":"tool_use","name":"<InventedTool>","id":"t","input":{"marker":"invented-tool-body"}},{"type":"tool_use","name":"InventedSuccess","id":"s"},{"type":"tool_use","name":"InventedFailure","id":"f"}]}}',
  // An answer that names no model is captured once a later line settles it.
  '{"type":"assistant","timestamp":"2031-01-02T00:00:03Z","message":{"id":"another-model-call","usage":{"input_tokens":2,"output_tokens":1,"cache_read_input_tokens":0,"cache_creation_input_tokens":0}}}',
  '{"type":"user","timestamp":"2031-01-02T00:00:04Z","message":{"content":[{"type":"tool_result","tool_use_id":"s","is_error":false},{"type":"tool_result","tool_use_id":"f","is_error":true}]}}'
]
const other =
  '{"type":"user","sessionId":"another-fixture","timestamp":"2031-01-02T00:00:01Z","cwd":"/invented/widgets"}\n'
const enrollment =
  '{"person":"octocat","machine":"test-machine","repositories":[{"repository":"example/widgets","clones":["/invented/widgets"]}]}'
const services = Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerNodeHttp)

layer(services)("agents view", (it) => {
  it.effect(
    "renders one captured session and releases the listener when the CLI exits",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError.PlatformError | PlatformError.BadArgument | S.SchemaError | HttpClientError.HttpClientError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner | HttpClient.HttpClient
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const home = yield* fs.makeTempDirectoryScoped()
      const repo = yield* path.fromFileUrl(new URL("../../../../../", import.meta.url))
      const projects = path.join(home, "projects")
      const widget = path.join(projects, "-invented-widgets")
      const data = path.join(home, ".local", "share", "agent-record")
      const enrollmentFile = path.join(home, "enrollment.json")
      yield* fs.makeDirectory(widget, { recursive: true })
      yield* fs.writeFileString(enrollmentFile, enrollment)
      yield* listPrivateModels(home)
      const owners = yield* listOwners({ folder: home, mine: ["/invented/widgets"] })
      yield* fs.writeFileString(path.join(widget, "viewer-fixture.jsonl"), `${A.join(transcript, "\n")}\n`)
      yield* fs.writeFileString(path.join(widget, "another-fixture.jsonl"), other)
      const cli = (args: ReadonlyArray<string>) =>
        ChildProcess.make("bun", ["run", "beep", "agents", ...args], {
          cwd: repo,
          extendEnv: true,
          env: { HOME: home, HTTP_PROXY: "http://127.0.0.1:1", NO_PROXY: "" }
        })
      const capture = yield* spawner.exitCode(
        cli(["capture", "--data", data, "--owners", owners, "--projects", projects, "--enrollment", enrollmentFile])
      )
      expect(capture).toBe(0)
      const rebuild = yield* spawner.exitCode(cli(["rebuild", "--data", data]))
      expect(rebuild).toBe(0)
      const absent = yield* spawner.string(cli(["view", "viewer", "--data", data]), { includeStderr: true })
      expect(absent).toContain("That session ID is absent")
      expect(absent).not.toContain("Open http")
      const url = yield* Effect.scoped(
        Effect.gen(function* () {
          const child = yield* spawner.spawn(cli(["view", "viewer-fixture"]))
          const line = yield* child.stdout.pipe(
            Stream.decodeText(),
            Stream.splitLines,
            Stream.filter(Str.startsWith("Open http://127.0.0.1:")),
            Stream.runHead
          )
          const url = /^Open (http:\/\/127\.0\.0\.1:\d+\/[^ ]+) /.exec(O.getOrElse(line, () => ""))?.[1] ?? ""
          expect(url).toMatch(/^http:/)
          const client = yield* HttpClient.HttpClient
          const page = yield* client.get(url)
          expect(page.status).toBe(200)
          expect(page.headers["cache-control"]).toBe("no-store")
          const html = yield* page.text
          expect(Str.split(html, "<strong>Turn</strong>")).toHaveLength(5)
          expect(Str.split(html, "<strong>Model call</strong>")).toHaveLength(3)
          expect(Str.split(html, "<strong>Tool call</strong>")).toHaveLength(4)
          expect(html).toContain('datetime="2031-01-02T00:00:01.000Z"')
          expect(html).toContain("<dt>Model</dt><dd>unknown</dd>")
          expect(html).toContain("<dt>Tool</dt><dd>&lt;InventedTool&gt;</dd></div><div><dt>Result</dt><dd>unknown</dd>")
          expect(html).toContain("<dt>Tool</dt><dd>InventedSuccess</dd></div><div><dt>Result</dt><dd>succeeded</dd>")
          expect(html).toContain("<dt>Tool</dt><dd>InventedFailure</dd></div><div><dt>Result</dt><dd>failed</dd>")
          expect(html).toContain("<dt>Input tokens</dt><dd>13</dd>")
          expect(html).toContain("<dt>Output tokens</dt><dd>7</dd>")
          expect(html).not.toMatch(/another-fixture|invented-(prompt|tool)-body|<InventedTool>/)
          expect((yield* client.get(new URL("/", url))).status).toBe(404)
          const wrongHost = HttpClientRequest.get(url).pipe(HttpClientRequest.setHeader("host", "elsewhere.invalid"))
          expect((yield* client.execute(wrongHost)).status).toBe(404)
          const endpoint = new URL("/v1/traces", url)
          expect((yield* client.post(endpoint)).status).toBe(404)
          const token = Str.slice(new URL(url).pathname, 1)
          const authorized = HttpClientRequest.post(endpoint).pipe(
            HttpClientRequest.setHeader("authorization", `Bearer ${token}`)
          )
          const malformed = authorized.pipe(HttpClientRequest.bodyText("{}", "application/json"))
          expect((yield* client.execute(malformed)).status).toBe(400)
          const duplicate = authorized.pipe(HttpClientRequest.bodyText('{"resourceSpans":[]}', "application/json"))
          expect((yield* client.execute(duplicate)).status).toBe(409)
          const retained = yield* client.get(url)
          const retainedHtml = yield* retained.text
          expect(retainedHtml).toBe(html)
          return url
        })
      )
      const closed = yield* Effect.option(HttpClient.get(url))
      assertNone(closed)
    }),
    30_000
  )
})

/**
 * Exercise the normal CLI door with synthetic evidence and an ephemeral viewer.
 *
 * @packageDocumentation
 */

import * as NodeHttpClient from "@effect/platform-node/NodeHttpClient"
import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

const transcript = [
  '{"type":"user","sessionId":"viewer-fixture","timestamp":"2031-01-02T00:00:01Z","cwd":"/invented/widgets","message":{"content":"invented-prompt-body"}}',
  '{"type":"assistant","sessionId":"viewer-fixture","timestamp":"2031-01-02T00:00:02Z","cwd":"/invented/widgets","message":{"id":"m","model":"invented-model","usage":{"input_tokens":13,"output_tokens":7,"cache_read_input_tokens":0,"cache_creation_input_tokens":0},"content":[{"type":"tool_use","name":"<InventedTool>","id":"t","input":{"marker":"invented-tool-body"}}]}}'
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
      PlatformError.PlatformError | PlatformError.BadArgument | HttpClientError.HttpClientError,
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
      yield* fs.writeFileString(path.join(widget, "viewer-fixture.jsonl"), `${A.join(transcript, "\n")}\n`)
      yield* fs.writeFileString(path.join(widget, "another-fixture.jsonl"), other)
      const cli = (args: ReadonlyArray<string>) =>
        ChildProcess.make("bun", ["run", "beep", "agents", ...args], {
          cwd: repo,
          extendEnv: true,
          env: { HOME: home, HTTP_PROXY: "http://127.0.0.1:1", NO_PROXY: "" }
        })
      const capture = yield* spawner.exitCode(
        cli(["capture", "--data", data, "--projects", projects, "--enrollment", enrollmentFile])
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
          expect(Str.split(html, "<strong>Turn</strong>")).toHaveLength(3)
          expect(html).toContain("<strong>Model call</strong>")
          expect(html).toContain("<strong>Tool call</strong>")
          expect(html).toContain("&lt;InventedTool&gt;")
          expect(html).toContain("<dd>unknown</dd>")
          expect(html).toContain("<dt>Input tokens</dt><dd>13</dd>")
          expect(html).toContain("<dt>Output tokens</dt><dd>7</dd>")
          expect(html).not.toMatch(/another-fixture|invented-(prompt|tool)-body|<InventedTool>/)
          expect((yield* client.get(new URL("/", url))).status).toBe(404)
          expect((yield* client.post(new URL("/v1/traces", url))).status).toBe(404)
          return url
        })
      )
      const closed = yield* Effect.option(HttpClient.get(url))
      assertNone(closed)
    }),
    30_000
  )
})

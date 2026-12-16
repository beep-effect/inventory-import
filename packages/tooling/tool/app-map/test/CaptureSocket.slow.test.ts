/**
 * Exercise a guarded browser subscription and ordinary refusal against an ephemeral loopback peer.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { buildSchema } from "graphql"

import type { CaptureRefusal } from "../src/CaptureRefusals.task.ts"
import { installCaptureSocket } from "../src/CaptureSocket.task.ts"
import type { Decision } from "../src/Guard.rules.ts"
import type { SessionPace } from "../src/SessionPace.task.ts"
import { makeSessionPace } from "../src/SessionPace.task.ts"
import { Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const init = '{"type":"connection_init"}'
const ping = '{"type":"ping"}'
const subscribe = '{"type":"subscribe","id":"one","payload":{"query":"subscription { tick }"}}'
const write = '{"type":"subscribe","id":"two","payload":{"query":"mutation { mark }"}}'
const complete = '{"type":"complete","id":"one"}'

const html = HttpServerResponse.html(`<output></output><script>
  const out = document.querySelector("output")
  const url = "ws://" + location.host + "/graphql"
  const socket = new WebSocket(url, "graphql-transport-ws")
  socket.onopen = () => {
    out.append(socket.protocol + " ")
    socket.send('${init}')
  }
  socket.onmessage = ({ data }) => {
    const frame = JSON.parse(data)
    if (frame.type === "connection_ack") socket.send('${ping}')
    if (frame.type === "pong") socket.send('${subscribe}')
    if (frame.type === "next") {
      out.append(frame.payload.data.tick + " ")
      socket.send('${complete}')
    }
    if (frame.type === "ping") socket.close()
  }
  socket.onclose = () => {
    const denied = new WebSocket(url + "-disabled", "graphql-transport-ws")
    denied.onclose = ({code}) => {
      out.append(code + " ")
      const writer = new WebSocket(url, "graphql-transport-ws")
      writer.onopen = () => writer.send('${init}')
      writer.onmessage = () => writer.send('${write}')
      writer.onclose = ({code}) => out.append(code)
    }
  }
</script>`)

layer(NodeServices.layer)("capture WebSocket", (it) => {
  it.effect(
    "paces a subscription, relays controls, and refuses an unlisted endpoint and a write",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const wire: string[] = []
      const upgrades: string[] = []
      const origin = yield* originFor(
        Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          if (!Str.startsWith(request.url, "/graphql")) return html
          upgrades.push(request.url)
          const first = upgrades.length === 1
          const socket = yield* request.upgrade
          const reader = yield* socket.reader
          const writer = yield* socket.writer
          const receive = reader.pull.pipe(
            Effect.tap(([frame]) =>
              Effect.sync(() => wire.push(typeof frame === "string" ? frame : new TextDecoder().decode(frame)))
            )
          )
          yield* receive
          yield* writer.write('{"type":"connection_ack"}')
          if (!first) {
            yield* receive.pipe(Effect.ignore)
            return HttpServerResponse.empty()
          }
          yield* receive
          yield* writer.write('{"type":"pong"}')
          yield* receive
          yield* writer.write('{"type":"next","id":"one","payload":{"data":{"tick":"ready"}}}')
          yield* receive
          yield* writer.write(ping)
          yield* reader.pull.pipe(Effect.ignore)
          return HttpServerResponse.empty()
        }).pipe(Effect.scoped, Effect.orDie)
      )
      const { context, raw } = yield* fixtureBrowser()
      yield* Effect.promise(() => context.setOffline(true))
      const host = new URL(origin).host
      const target = Target.make({
        id: "socket-fixture",
        hosts: [host],
        apiHost: host,
        graphqlPaths: ["/graphql"],
        denyPaths: [],
        rules: [],
        pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
        capture: { recordHosts: [host], denyRoutes: [], denyDialogs: [], maskFields: [] },
        components: [],
        secrets: [],
        folders: { raw, lock: "unused", map: "unused" }
      })
      const budget = yield* makeSessionPace(target)
      const counts: number[] = []
      const request: SessionPace["request"] = dual(
        2,
        (url: string, decide: (count: number) => Decision): Effect.Effect<Decision> =>
          budget.request(url, (count) => {
            counts.push(count)
            return decide(count)
          })
      )
      const refusals: Array<readonly [string, string]> = []
      const stops: string[] = []
      yield* installCaptureSocket({
        context,
        target,
        pace: { ...budget, request },
        schema: buildSchema(
          "type Query { ready: Boolean } type Subscription { tick: String } type Mutation { mark: Boolean }"
        ),
        onRefusal: ({ key, reason }: CaptureRefusal): void => {
          refusals.push([key, reason])
        },
        stop: (reason) => {
          stops.push(reason)
        }
      })
      yield* Effect.promise(() => context.setOffline(false))
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(origin))
      yield* Effect.promise(() =>
        page.getByText("graphql-transport-ws ready 1008 1008", { exact: true }).waitFor({ timeout: 8000 })
      )
      expect(upgrades).toEqual(["/graphql", "/graphql"])
      expect(wire).toEqual([init, ping, subscribe, complete, init])
      expect(counts).toEqual([0, 1, 2, 2, 3])
      expect(refusals).toEqual([
        ["socket-upgrade", "GraphQL WebSocket endpoint is outside the capture policy."],
        ["socket-operation", "A write requires a single named root field over POST"]
      ])
      expect(stops).toEqual([])
    }, Effect.scoped),
    { timeout: 15000 }
  )
})

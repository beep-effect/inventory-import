/**
 * Exercise a guarded browser subscription and ordinary refusal against an ephemeral loopback peer.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { originFor } from "./fixtures/Loopback.fixture.ts"
import { subscriptionTrial } from "./fixtures/Subscription.fixture.ts"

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
    if (frame.type === "ping") socket.close(4001,"done")
  }
  socket.onclose = event => {
    out.append(event.code + " " + event.reason + " ")
    const denied = new WebSocket(url + "-disabled", "graphql-transport-ws")
    denied.onclose = ({code}) => {
      out.append(code + " ")
      const writer = new WebSocket(url, "graphql-transport-ws")
      writer.onopen = () => writer.send('${init}')
      writer.onmessage = () => writer.send('${write}')
      writer.onclose = ({code}) => {
        out.append(code + " ")
        const failed = new WebSocket(url + "-refused", "graphql-transport-ws")
        failed.onerror = () => out.append("error ")
        failed.onclose = event => out.append(event.code)
      }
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
      const headers: Array<ReadonlyArray<string | undefined>> = []
      const origin = yield* originFor(
        Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          if (!Str.startsWith(request.url, "/graphql")) return html
          upgrades.push(request.url)
          headers.push([
            request.headers.cookie,
            request.headers.origin,
            request.headers["user-agent"],
            request.headers["sec-websocket-protocol"]
          ])
          if (request.url === "/graphql-refused") return HttpServerResponse.empty({ status: 403 })
          const first = upgrades.length % 3 === 1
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
      const { counts, refusals, stops, traffic, agent } = yield* subscriptionTrial(origin)
      expect(traffic).toContain("SocketSent")
      expect(traffic).toContain("SocketReceived")
      const expected = ["/graphql", "/graphql", "/graphql-refused"]
      expect(upgrades).toEqual(expected)
      expect(wire).toEqual([init, ping, subscribe, complete, init])
      expect(counts).toEqual([0, 1, 2, 2, 3, 3])
      expect(refusals).toEqual([
        ["socket-upgrade", "GraphQL WebSocket endpoint is outside the capture policy."],
        ["socket-operation", "A write requires a single named root field over POST"]
      ])
      expect(stops).toEqual([])
      const paths = yield* Path.Path
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const exit = yield* spawner.exitCode(
        ChildProcess.make("bun", [paths.resolve(import.meta.dirname, "fixtures/Subscription.main.ts")], {
          env: { APP_MAP_FIXTURE_ORIGIN: origin },
          extendEnv: true,
          stderr: "inherit"
        })
      )
      expect(exit).toBe(0)
      expect(upgrades).toEqual([...expected, ...expected])
      expect(wire).toEqual([init, ping, subscribe, complete, init, init, ping, subscribe, complete, init])
      for (const handshake of headers)
        expect(handshake).toEqual(["session=fixture", origin, agent, "graphql-transport-ws"])
    }, Effect.scoped),
    { timeout: 30000 }
  )
})

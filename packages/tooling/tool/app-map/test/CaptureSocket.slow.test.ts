/**
 * Exercise a guarded browser subscription and ordinary refusal against an ephemeral loopback peer.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Queue from "effect/Queue"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { buildSchema } from "graphql"

import { installCaptureHttp } from "../src/CaptureHttp.task.ts"
import { installCaptureSocket } from "../src/CaptureSocket.task.ts"
import { observeOwnerSockets } from "../src/OwnerSocket.task.ts"
import { makeSessionPace } from "../src/SessionPace.task.ts"
import { Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"
import { subscriptionTrial } from "./fixtures/Subscription.fixture.ts"

const init = '{"type":"connection_init"}'
const ping = '{"type":"ping"}'
const subscribe = '{"type":"subscribe","id":"one","payload":{"query":"subscription { tick }"}}'
const write = '{"type":"subscribe","id":"two","payload":{"query":"mutation { mark }"}}'
const complete = '{"type":"complete","id":"one"}'

// What a handshake carried, in words a failed comparison can print: the names of its cookies, and never a value.
const cookiesOf = (header: string | undefined): string => {
  if (header === undefined) return "no Cookie header"
  if (header === "session=fixture") return "session, as the trial set it"
  const names = A.map(Str.split(header, "; "), (pair) => Str.split(pair, "=")[0])
  return names.length + " other than the trial set: " + A.join(names, ", ")
}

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
  // Chrome deletes a profile's session cookies shortly after its last window closes. A launch that left no page open
  // raced that deletion with the cookie a trial added next, and a handshake went out without its session.
  it.effect(
    "hands out an owned browser with its blank page open, launched online or offline, so a session cookie is kept",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
    > {
      const opened = (offline: boolean) =>
        fixtureBrowser({ offline }).pipe(
          Effect.map(({ context }) => A.map(context.pages(), (page) => page.url())),
          Effect.scoped
        )
      const online = yield* opened(false)
      expect(online).toEqual(["about:blank"])
      const offline = yield* opened(true)
      expect(offline).toEqual(["about:blank"])
    }),
    { timeout: 20000 }
  )
  it.effect(
    "binds subscriptions to their sending document, checks every ancestor and releases the peer",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const closed = yield* Queue.unbounded<number>()
      const handshakes: Array<ReadonlyArray<string | undefined>> = []
      const origin = yield* originFor(
        Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          if (request.url !== "/graphql") return HttpServerResponse.html("<main>document</main>")
          const socket = yield* request.upgrade
          handshakes.push([request.headers.origin, request.headers.cookie])
          const number = handshakes.length
          const reader = yield* socket.reader
          const writer = yield* socket.writer
          yield* reader.pull
          yield* writer.write('{"type":"connection_ack"}')
          yield* reader.pull.pipe(
            Effect.ignore({ log: "Debug", message: "The subscription peer disconnected" }),
            Effect.ensuring(Queue.offer(closed, number))
          )
          return HttpServerResponse.empty()
        }).pipe(Effect.scoped, Effect.orDie)
      )
      const secondary = yield* HttpServerResponse.html("<main>sibling</main>").pipe(Effect.succeed, originFor)
      const sibling = new URL(secondary)
      sibling.hostname = new URL(origin).hostname === "localhost" ? "127.0.0.1" : "localhost"
      const host = new URL(origin).host
      const { context, raw } = yield* fixtureBrowser({ offline: true, ownerTransport: true })
      yield* Effect.promise(() =>
        context.addCookies([{ url: origin, name: "private", value: "fixture", httpOnly: true, sameSite: "Strict" }])
      )
      const target = Target.make({
        id: "socket-lifetime",
        hosts: [host, sibling.host],
        apiHost: host,
        graphqlPaths: ["/graphql"],
        denyPaths: [],
        rules: [],
        pace: { requestsPerMinute: 60, actionIntervalMs: 1000 },
        capture: { recordHosts: [host], denyRoutes: [], denyDialogs: [], maskFields: [] },
        components: [],
        secrets: [],
        folders: { raw, lock: "unused", map: "unused" }
      })
      let id = ""
      yield* observeOwnerSockets({
        context,
        emit: (line) => {
          id = line.requestId
        }
      })
      const issues: string[] = []
      const owner = {
        context,
        target,
        pace: yield* makeSessionPace(target),
        schema: buildSchema("type Query { ready: Boolean } type Subscription { tick: String }"),
        mayWrite: () => false,
        onRefusal: () => {
          issues.push("refused")
        },
        stop: (message: string) => {
          issues.push(message)
        }
      }
      yield* installCaptureSocket(owner)
      yield* installCaptureHttp(owner)
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto(origin))
      const open = `new Promise(resolve=>{
        const ws = window.trial = new WebSocket("ws://${host}/graphql","graphql-transport-ws")
        ws.onopen=()=>ws.send('${init}')
        ws.onmessage=()=>resolve("ack")
        ws.onclose=event=>resolve(event.code)
        setTimeout(()=>resolve("timeout"),3000)
      })`
      const addFrame = (url: string) => `new Promise(resolve=>{
        const frame=document.createElement("iframe")
        frame.onload=()=>resolve(true)
        frame.src="${url}"
        document.body.append(frame)
      })`
      for (const name of ["first", "second"])
        yield* Effect.promise(() => page.evaluate(addFrame(sibling.origin + "/" + name)))
      const [first, second] = page.mainFrame().childFrames()
      assertTrue(first !== undefined)
      assertTrue(second !== undefined)
      const opened = yield* Effect.promise(() => page.evaluate(open))
      expect(opened).toBe("ack")
      expect(id).toMatch(/^[0-9a-f]{32}$/)
      const foreign = yield* Effect.promise(() =>
        first.evaluate(`__mapSocketRequest({_tag:"Close",id:"${id}",code:1000,reason:""})`)
      )
      const malformed = yield* Effect.promise(() =>
        page.evaluate(`__mapSocketRequest({_tag:"Text",id:"${id}",data:3})`)
      )
      expect([foreign, malformed]).toEqual([false, false])
      yield* Effect.promise(() => first.evaluate('parent.frames[1].location.replace("about:blank")'))
      yield* Effect.promise(() => second.waitForURL("about:blank"))
      const blank = yield* Effect.promise(() => second.evaluate(open))
      expect(blank).toBe(1006)
      yield* Effect.promise(() => first.evaluate(addFrame(origin + "/nested")))
      const [nested] = first.childFrames()
      assertTrue(nested !== undefined)
      const nestedResult = yield* Effect.promise(() => nested.evaluate(open))
      expect(nestedResult).toBe("ack")
      expect(handshakes).toEqual([
        [origin, "private=fixture"],
        [origin, undefined]
      ])
      yield* Effect.promise(() => first.evaluate('document.querySelector("iframe").remove()'))
      const detached = yield* Queue.take(closed)
      expect(detached).toBe(2)
      yield* Effect.promise(() => page.goto(origin + "/next"))
      const navigated = yield* Queue.take(closed)
      expect(navigated).toBe(1)
      const reopened = yield* Effect.promise(() => page.evaluate(open))
      expect(reopened).toBe("ack")
      const noCode = yield* Effect.promise(() =>
        page.evaluate("new Promise(resolve=>{trial.onclose=e=>resolve(e.code);trial.close()})")
      )
      expect(noCode).toBe(1005)
      const graceful = yield* Queue.take(closed)
      expect(graceful).toBe(3)
      const finalOpen = yield* Effect.promise(() => page.evaluate(open))
      expect(finalOpen).toBe("ack")
      yield* Effect.promise(() => page.close())
      const pageClosed = yield* Queue.take(closed)
      expect(pageClosed).toBe(4)
      expect(issues).toEqual([])
    }, Effect.scoped),
    { timeout: 20000 }
  )
  it.effect(
    "paces a subscription, relays controls, and refuses an unlisted endpoint and a write",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const wire: string[] = []
      const upgrades: string[] = []
      const handshakes: Array<Readonly<Record<string, string | undefined>>> = []
      let runtime = "Node"
      const origin = yield* originFor(
        Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          if (!Str.startsWith(request.url, "/graphql")) return html
          upgrades.push(request.url)
          handshakes.push({
            handshake: upgrades.length + " " + request.url + " from " + runtime,
            cookies: cookiesOf(request.headers.cookie),
            origin: request.headers.origin,
            agent: request.headers["user-agent"],
            protocol: request.headers["sec-websocket-protocol"]
          })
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
      runtime = "Bun"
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
      // One comparison of all six, so a failure names each handshake that differs, its path and its runtime.
      expect(handshakes).toEqual(
        A.map(
          [
            "1 /graphql from Node",
            "2 /graphql from Node",
            "3 /graphql-refused from Node",
            "4 /graphql from Bun",
            "5 /graphql from Bun",
            "6 /graphql-refused from Bun"
          ],
          (handshake) => ({
            handshake,
            cookies: "session, as the trial set it",
            origin,
            agent,
            protocol: "graphql-transport-ws"
          })
        )
      )
    }, Effect.scoped),
    { timeout: 30000 }
  )
})

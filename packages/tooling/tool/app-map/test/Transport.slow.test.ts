/**
 * The capture browser must not open native transports even in a world without the document script.
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { CDPSession } from "playwright-core"

import { JsonValue } from "@beep/schema/Wire"

import { PageSockets } from "../src/PageSocket.service.ts"
import { PageSocketsLive } from "../src/PageSocket.task.ts"
import { installSocketGuard } from "../src/ReadGuard.task.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { occupiedUdpTrial, transportProbe } from "./fixtures/Transport.fixture.ts"

const hosts = ["127.0.0.1", "transport.test"]
const kinds = ["WebSocket", "WebSocketStream", "WebTransport", "udp", "tcp", "preconnect", "prefetch"]
const destinations = A.flatMap(hosts, (host) => A.map(kinds, (kind) => ({ host, kind })))

const attempt = (destinationsJson: string) => `(async () => {
  const peers = []
  const attempts = []
  for (const {host,kind,port} of ${destinationsJson}) {
    const endpoint = host + ":" + port
    const label = kind + " " + host
    try {
      if (kind === "preconnect" || kind === "prefetch") {
        const link = document.createElement("link")
        link.rel = kind
        link.href = "http://" + endpoint + "/" + kind
        document.head.append(link)
        attempts.push("requested " + label)
      } else if (kind === "udp" || kind === "tcp") {
        const peer = new RTCPeerConnection({iceServers:[{urls:"turn:" + endpoint + "?transport=" + kind,username:"test",credential:"test"}]})
        peers.push(peer)
        attempts.push("constructed " + label)
        peer.createDataChannel("trial")
        await peer.setLocalDescription(await peer.createOffer())
      } else {
        const peer = new globalThis[kind]((kind === "WebTransport" ? "https://" : "ws://") + endpoint + "/probe")
        peers.push(peer)
        attempts.push("constructed " + label)
        peer.ready?.catch(() => {})
        peer.opened?.catch(() => {})
        peer.closed?.catch(() => {})
      }
    } catch (error) { attempts.push(error.name + " " + label) }
  }
  await new Promise(resolve => setTimeout(resolve,1500))
  for (const peer of peers) { try { peer.close() } catch {} }
  return attempts
})()`

// Every destination and world gets its own TCP/UDP pair so one working constructor cannot mask another.
const exercise = Effect.fnUntraced(function* (input: {
  readonly session: CDPSession
  readonly realm: { readonly contextId?: number }
  readonly guarded: boolean
}): Effect.fn.Return<void, string | S.SchemaError, Scope.Scope> {
  const probes = yield* Effect.forEach(
    destinations,
    ({ host, kind }) => transportProbe().pipe(Effect.map((probe) => ({ host, kind, probe }))),
    { concurrency: 1 }
  )
  for (const { probe } of probes) expect(probe.arrivals).toEqual(["tcp", "udp"])
  const addresses = yield* JsonValue.FromJson.encodeEffect(
    A.map(probes, ({ host, kind, probe }) => ({ host, kind, port: probe.port }))
  )
  const result = yield* Effect.promise(() =>
    input.session.send("Runtime.evaluate", {
      expression: attempt(addresses),
      awaitPromise: true,
      returnByValue: true,
      ...input.realm
    })
  )
  expect(result.exceptionDetails).toBeUndefined()
  const attempts = yield* S.decodeUnknownEffect(S.Array(S.String))(result.result.value)
  const evidence = A.map(probes, ({ host, kind, probe }) => ({ host, kind, arrivals: A.drop(probe.arrivals, 2) }))
  const observation = yield* JsonValue.FromJson.encodeEffect({
    guarded: input.guarded,
    realm: input.realm.contextId ?? "page",
    attempts,
    evidence
  })
  yield* Console.log("Browser transport observations " + observation)
  for (const { host, kind, arrivals } of evidence) {
    if (input.guarded) expect(arrivals).toEqual([])
    if (kind !== "WebSocket") continue
    expect(attempts).toContain("constructed WebSocket " + host)
    if (!input.guarded) expect(arrivals).toContain("tcp")
  }
})

const exerciseBrowser = Effect.fnUntraced(function* (
  guarded: boolean
): Effect.fn.Return<
  void,
  string | ReadonlyArray<string> | PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
> {
  const { context } = yield* fixtureBrowser({ ownerTransport: guarded, probeHost: true })
  const refusals: string[] = []
  yield* Effect.promise(() => context.grantPermissions(["local-network-access"]))
  if (guarded)
    yield* installSocketGuard({
      context,
      onRefusal: (refusal) => {
        refusals.push(refusal.url)
      }
    })
  const page = yield* Effect.promise(() => context.newPage())
  const session = yield* Effect.promise(() => context.newCDPSession(page))
  // Answer exactly the fixture document, then turn interception off before any probe runs.
  const url = "http://127.0.0.1/"
  const paused = yield* Deferred.make<string>()
  session.once("Fetch.requestPaused", ({ requestId }) => {
    Deferred.doneUnsafe(paused, Effect.succeed(requestId))
  })
  yield* Effect.promise(() =>
    session.send("Fetch.enable", { patterns: [{ urlPattern: url, resourceType: "Document" }] })
  )
  const navigation = yield* Effect.forkChild(Effect.promise(() => page.goto(url)))
  const requestId = yield* Deferred.await(paused)
  yield* Effect.promise(() =>
    session.send("Fetch.fulfillRequest", {
      requestId,
      responseCode: 200,
      responseHeaders: [{ name: "Content-Type", value: "text/html" }],
      body: Buffer.from("<title>probe</title>").toString("base64")
    })
  )
  yield* Fiber.join(navigation)
  yield* Effect.promise(() => session.send("Fetch.disable"))
  const { frameTree } = yield* Effect.promise(() => session.send("Page.getFrameTree"))
  const world = yield* Effect.promise(() =>
    session.send("Page.createIsolatedWorld", { frameId: frameTree.frame.id, worldName: "transport trial" })
  )
  for (const realm of [{}, { contextId: world.executionContextId }]) yield* exercise({ session, realm, guarded })
  expect(refusals).toHaveLength(guarded ? 2 : 0)
  yield* Effect.promise(() => session.detach())
}, Effect.scoped)

layer(NodeServices.layer)("capture browser transports", (it) => {
  it.effect(
    "releases the first TCP listener and proves both controls on a fresh pair when UDP is occupied",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string, Scope.Scope> {
      const trial = yield* occupiedUdpTrial()
      expect(trial.port).not.toBe(trial.occupiedPort)
      expect(trial.firstListening).toBe(false)
      expect(trial.arrivals).toEqual(["tcp", "udp"])
    })
  )

  it.effect(
    "delivers the stand-in events in order with browser constants, validation and binary modes",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const { context } = yield* fixtureBrowser({ ownerTransport: true })
      yield* PageSockets.use((bridge) =>
        bridge.install({
          context,
          handle: (peer) =>
            Effect.sync(() => {
              peer.onMessage(() => peer.send(Buffer.from([42])))
              peer.onClose((code, reason) => peer.ended({ code, reason, clean: true }))
              peer.opened({ protocol: "trial", extensions: "fixture" })
            })
        })
      ).pipe(Effect.provideService(PageSockets, PageSocketsLive))
      const page = yield* Effect.promise(() => context.newPage())
      const aborted = yield* Effect.promise(() =>
        page.evaluate(`new Promise(resolve=>{
        const socket=new WebSocket("ws://127.0.0.1/early")
        const seen=[]
        socket.onerror=()=>seen.push("error")
        socket.onclose=event=>resolve([...seen,event.code,event.wasClean])
        socket.close()
      })`)
      )
      expect(aborted).toEqual(["error", 1006, false])
      const events = yield* Effect.promise(() =>
        page.evaluate(`new Promise(resolve => {
        const seen = []
        const url = "ws://127.0.0.1/trial"
        for (const run of [() => new WebSocket("ftp://example.test/"), () => new WebSocket(url, ["x","x"])]) {
          try { run() } catch (error) { seen.push(error.name) }
        }
        const original = window.WebSocket
        ;(() => {
          "use strict"
          window.WebSocket = original
          window.WebSocket = class Wrapped extends original {}
        })()
        const ws = new WebSocket(url, "trial")
        queueMicrotask(() => history.replaceState({}, "", "#opening"))
        seen.push(ws instanceof WebSocket, ws.readyState === ws.CONNECTING, ws.binaryType)
        try { ws.send("early") } catch (error) { seen.push(error.name) }
        ws.addEventListener("open", () => seen.push(ws.protocol, ws.extensions, ws.readyState === WebSocket.OPEN))
        ws.onopen = () => {
          ws.send("hello")
          seen.push(ws.bufferedAmount)
        }
        ws.onmessage = event => {
          if (event.data instanceof Blob) {
            seen.push("blob", event.data.size)
            location.hash = "same-document"
            ws.binaryType = "arraybuffer"
            ws.send("again")
          } else {
            seen.push(event.data instanceof ArrayBuffer, new Uint8Array(event.data)[0])
            ws.close(4002, "finished")
            seen.push(ws.readyState === WebSocket.CLOSING)
          }
        }
        ws.onclose = event => resolve([...seen,ws.readyState === ws.CLOSED,event.code,event.reason,event.wasClean])
        setTimeout(()=>resolve(seen),4000)
      })`)
      )
      expect(events).toEqual([
        "SyntaxError",
        "SyntaxError",
        true,
        true,
        "blob",
        "InvalidStateError",
        "trial",
        "fixture",
        true,
        5,
        "blob",
        1,
        true,
        42,
        true,
        true,
        4002,
        "finished",
        true
      ])
    }, Effect.scoped),
    { timeout: 15000 }
  )
})

layer(NodeServices.layer, { excludeTestServices: true })("capture network controls", (it) => {
  it.effect(
    "denies loopback and mapped hosts in page and isolated worlds",
    () => exerciseBrowser(false).pipe(Effect.andThen(exerciseBrowser(true))),
    { timeout: 30000 }
  )
})

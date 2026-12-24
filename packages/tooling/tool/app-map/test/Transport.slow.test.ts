/**
 * The capture browser must not open native transports even in a world without the document script.
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { PageSockets } from "../src/PageSocket.service.ts"
import { PageSocketsLive } from "../src/PageSocket.task.ts"
import { installSocketGuard } from "../src/ReadGuard.task.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { transportProbe } from "./fixtures/Transport.fixture.ts"

const attempt = (port: number) => `(async () => {
  for (const rel of ["preconnect","prefetch"]) {
    const link = document.createElement("link")
    link.rel = rel
    link.href = "http://transport.test:${port}/" + rel
    document.head.append(link)
  }
  const peers = []
  const attempts = []
  for (const host of ["127.0.0.1","transport.test"]) {
    const endpoint = host + ":${port}"
    for (const name of ["WebSocket","WebSocketStream","WebTransport"]) {
      if (!(name in globalThis)) continue
      attempts.push(name + " " + host)
      try {
        const peer = new globalThis[name]((name === "WebTransport" ? "https://" : "ws://") + endpoint + "/probe")
        peers.push(peer)
        peer.ready?.catch(() => {})
        peer.opened?.catch(() => {})
        peer.closed?.catch(() => {})
      } catch {}
    }
    for (const transport of ["udp","tcp"]) {
      attempts.push(transport + " " + host)
      try {
        const peer = new RTCPeerConnection({iceServers:[{urls:"turn:" + endpoint + "?transport=" + transport,username:"test",credential:"test"}]})
        peers.push(peer)
        peer.createDataChannel("trial")
        await peer.setLocalDescription(await peer.createOffer())
      } catch {}
    }
  }
  await new Promise(resolve => setTimeout(resolve,1500))
  for (const peer of peers) { try { peer.close() } catch {} }
  return attempts
})()`

layer(NodeServices.layer)("capture browser transports", (it) => {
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
      ).pipe(Effect.provide(PageSocketsLive))
      const page = yield* Effect.promise(() => context.newPage())
      const events = yield* Effect.promise(() =>
        page.evaluate(`new Promise(resolve => {
        const seen = []
        const url = "ws://127.0.0.1/trial"
        for (const run of [() => new WebSocket("ftp://example.test/"), () => new WebSocket(url, ["x","x"])]) {
          try { run() } catch (error) { seen.push(error.name) }
        }
        const ws = new WebSocket(url, "trial")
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

  it.effect(
    "denies loopback and mapped hosts in page and isolated worlds",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const { port, arrivals } = yield* transportProbe()
      expect(arrivals).toEqual(["tcp", "udp"])
      // A second Chrome uses the same test resolver without the proxy. This catches a bad hostname mapping.
      yield* Effect.scoped(
        Effect.gen(function* () {
          const control = yield* fixtureBrowser({ probeHost: true })
          const browser = yield* Effect.promise(() => control.context.newPage())
          for (const host of ["127.0.0.1", "transport.test"]) {
            yield* Effect.promise(() =>
              browser.evaluate(`new Promise(resolve => {
            const socket = new WebSocket("ws://${host}:${port}/control")
            socket.onclose = () => resolve(true)
          })`)
            )
          }
        })
      )
      const controls = ["tcp", "udp", "tcp", "tcp"]
      expect(arrivals).toEqual(controls)
      const { context } = yield* fixtureBrowser({ ownerTransport: true, probeHost: true })
      const refusals: string[] = []
      yield* installSocketGuard({
        context,
        onRefusal: (refusal) => {
          refusals.push(refusal.url)
        }
      })
      yield* Effect.promise(() =>
        context.route("http://127.0.0.1/**", (route) =>
          route.fulfill({ contentType: "text/html", body: "<title>probe</title>" })
        )
      )
      const page = yield* Effect.promise(() => context.newPage())
      yield* Effect.promise(() => page.goto("http://127.0.0.1/"))
      const session = yield* Effect.promise(() => context.newCDPSession(page))
      const { frameTree } = yield* Effect.promise(() => session.send("Page.getFrameTree"))
      const world = yield* Effect.promise(() =>
        session.send("Page.createIsolatedWorld", { frameId: frameTree.frame.id, worldName: "transport trial" })
      )
      for (const contextId of [undefined, world.executionContextId]) {
        const result = yield* Effect.promise(() =>
          session.send("Runtime.evaluate", {
            expression: attempt(port),
            awaitPromise: true,
            returnByValue: true,
            ...(contextId === undefined ? {} : { contextId })
          })
        )
        expect(result.exceptionDetails).toBeUndefined()
        for (const host of ["127.0.0.1", "transport.test"]) {
          for (const name of ["WebSocket", "WebTransport", "udp", "tcp"])
            expect(result.result.value).toContain(name + " " + host)
        }
        expect(arrivals).toEqual(controls)
      }
      expect(refusals).toHaveLength(2)
      yield* Effect.promise(() => session.detach())
    }, Effect.scoped),
    { timeout: 15000 }
  )
})

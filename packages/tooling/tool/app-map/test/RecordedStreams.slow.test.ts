/**
 * Read back filtered JSONL from a cross-site frame, verify its digest, and check each event against its loopback peer.
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Hex from "effect/encoding/Hex"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import * as Socket from "effect/socket/Socket"

import type { Route } from "playwright-core"

import { withStatics } from "@beep/schema/SchemaUtils"
import { JsonValue } from "@beep/schema/Wire"

import { installCaptureHttp } from "../src/CaptureHttp.task.ts"
import { installCaptureSocket } from "../src/CaptureSocket.task.ts"
import { recordNetwork } from "../src/Har.task.ts"
import { readManifestInput } from "../src/ManifestInput.task.ts"
import type { ScrubHit } from "../src/Scrub.schema.ts"
import { scrub } from "../src/Scrub.task.ts"
import { makeSessionPace } from "../src/SessionPace.task.ts"
import { CaptureManifest, Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const RecordedRowFromJson = S.fromJsonString(
  S.Struct({ source: S.Int, kind: S.String, url: S.String, data: S.String })
).pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) })))
const RecordedHarFromJson = S.fromJsonString(S.Struct({ log: S.Struct({ entries: S.Array(S.JsonObject) }) })).pipe(
  withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec) }))
)
const privateMarker = "excluded-stream-marker"
const feed = "/feed?signature=fixture-signed-socket"
const reply = '{"kind":"subscribed","access_token":"fixture-frame-token"}'
const frame = HttpServerResponse.html(`<output></output><script>
  const privateStream = new EventSource("/private/events")
  privateStream.onmessage = () => {
    privateStream.close()
    const stream = new EventSource("/events")
    stream.onmessage = ({data}) => {
      document.querySelector("output").append(data + " ")
      if (data !== "ready") return
      stream.close()
      const socket = new WebSocket("ws://" + location.host + "${feed}")
      socket.onopen = () => socket.send("subscribe")
      socket.onmessage = ({ data }) => {
        document.querySelector("output").append(JSON.parse(data).kind)
        socket.close()
      }
    }
  }
</script>`)

layer(NodeServices.layer)("recorded stream evidence", (it) => {
  it.effect(
    "records both directions of owner traffic only on a recording host and drains replies before close",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      string | ReadonlyArray<string> | PlatformError.PlatformError | HttpServerError.ServeError | S.SchemaError,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const fs = yield* FileSystem.FileSystem
      const received: string[] = []
      const serve = Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        if (!Str.startsWith(request.url, "/live?")) return HttpServerResponse.html("<main>owner trial</main>")
        const socket = yield* request.upgrade
        const reader = yield* socket.reader
        const writer = yield* socket.writer
        const [first] = yield* reader.pull
        received.push(typeof first === "string" ? first : new TextDecoder().decode(first))
        for (const value of ["one", "two", "three"]) yield* writer.write(value)
        yield* writer.write(new Socket.CloseEvent(4001, "complete"))
        return HttpServerResponse.empty()
      }).pipe(Effect.scoped, Effect.orDie)
      const origin = yield* originFor(serve)
      const excluded = yield* originFor(serve)
      const host = new URL(origin).host
      const other = new URL(excluded).host
      const { context, raw } = yield* fixtureBrowser({ offline: true, ownerTransport: true })
      const target = Target.make({
        id: "owner-streams",
        hosts: [host, other],
        apiHost: host,
        graphqlPaths: [],
        denyPaths: [],
        rules: [],
        pace: { requestsPerMinute: 60, actionIntervalMs: 1000 },
        capture: {
          recordHosts: [host],
          denyRoutes: [],
          denyDialogs: [],
          maskFields: [],
          readSockets: [{ path: "/live", reads: ["Items.watch"] }]
        },
        components: [],
        secrets: [],
        folders: { raw, lock: "unused", map: "unused" }
      })
      const errors: string[] = []
      const owner = {
        context,
        target,
        pace: yield* makeSessionPace(target),
        mayWrite: () => false,
        onRefusal: () => {
          errors.push("refused")
        },
        stop: (reason: string) => {
          errors.push(reason)
        }
      }
      yield* installCaptureSocket(owner)
      yield* installCaptureHttp(owner)
      const read = '{"id":1,"tag":"Items.watch","payload":{}}'
      const manifest = yield* recordNetwork({
        context,
        target,
        targetDirectory: homedir(),
        during: Effect.fnUntraced(function* (attach): Effect.fn.Return<void, string> {
          const page = yield* Effect.promise(() => context.newPage())
          yield* attach(page)
          yield* Effect.promise(() => page.goto(origin))
          for (const destination of [host, other]) {
            const observed = yield* Effect.promise(() =>
              page.evaluate(`new Promise(resolve=>{
            const ws = new WebSocket("ws://${destination}/live?read=${encodeURIComponent(read)}")
            const frames=[]
            ws.onopen=()=>ws.send('${read}')
            ws.onmessage=event=>{
              frames.push(event.data)
              if (event.data === "one") ws.send('${read}')
            }
            ws.onerror=()=>frames.push("error")
            ws.onclose=event=>resolve([...frames,event.code,event.reason])
            setTimeout(()=>resolve(frames),4000)
          })`)
            )
            expect(observed).toEqual(["one", "two", "three", 4001, "complete"])
          }
        })
      })
      expect(errors).toEqual([])
      expect(received).toEqual([read, read])
      const [, entry] = manifest.files
      assertTrue(entry !== undefined)
      const saved = yield* fs.readFileString(entry.path)
      const rows = yield* Effect.forEach(
        Str.split(Str.trimEnd(saved), "\n"),
        (line) => RecordedRowFromJson.decodeEffect(line),
        { concurrency: 1 }
      )
      expect(A.map(rows, (row) => [row.source, row.kind, row.data])).toEqual([
        [0, "SocketSent", read],
        [0, "SocketReceived", "one"],
        [0, "SocketReceived", "two"],
        [0, "SocketReceived", "three"]
      ])
      for (const row of rows) expect(new URL(row.url).host).toBe(host)
    }, Effect.scoped),
    { timeout: 20000 }
  )
  it.effect(
    "writes ordered frame events and both socket directions and omits an excluded stream",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | string
      | ReadonlyArray<string>
      | PlatformError.PlatformError
      | HttpServerError.ServeError
      | S.SchemaError
      | ScrubHit,
      FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
    > {
      const fs = yield* FileSystem.FileSystem
      const peer: Array<string> = []
      const child = yield* originFor(
        Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          if (request.url === feed) {
            const socket = yield* request.upgrade
            const reader = yield* socket.reader
            const writer = yield* socket.writer
            const [message] = yield* reader.pull
            peer.push(typeof message === "string" ? message : new TextDecoder().decode(message))
            yield* writer.write(reply)
            yield* reader.pull.pipe(Effect.ignore)
            return HttpServerResponse.empty()
          }
          if (request.url === "/events" || request.url === "/private/events") {
            const data = request.url === "/events" ? ["opened", "ready"] : [privateMarker]
            return HttpServerResponse.stream(
              Stream.fromIterable(data).pipe(
                Stream.map((word) => "data: " + word + "\n\n"),
                Stream.encodeText
              ),
              { contentType: "text/event-stream" }
            )
          }
          return frame
        }).pipe(Effect.scoped, Effect.orDie)
      )
      const childUrl = new URL(child)
      childUrl.hostname = "localhost"
      const parent = yield* HttpServerResponse.html('<iframe src="' + childUrl.origin + '/"></iframe>').pipe(
        Effect.succeed,
        originFor
      )
      const { context, raw } = yield* fixtureBrowser()
      const hosts: [string, string] = [new URL(parent).host, childUrl.host]
      const target = Target.make({
        id: "stream-fixture",
        hosts,
        apiHost: childUrl.host,
        graphqlPaths: [],
        denyPaths: [],
        rules: [],
        pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
        capture: { recordHosts: [childUrl.host], denyRoutes: ["/private"], denyDialogs: [], maskFields: [] },
        components: [],
        secrets: [],
        folders: { raw, lock: "unused", map: "unused" }
      })
      const services = yield* Effect.context<never>()
      const manifest = yield* recordNetwork({
        context,
        target,
        targetDirectory: homedir(),
        during: Effect.fnUntraced(function* (attach): Effect.fn.Return<void, string> {
          const routeRead = Effect.fnUntraced(function* (route: Route): Effect.fn.Return<void, string> {
            const request = route.request()
            if (request.method() !== "GET" || !A.contains(hosts, new URL(request.url()).host))
              return yield* Effect.promise(() => route.abort("blockedbyclient"))
            if (request.resourceType() === "eventsource") yield* attach(request.frame())
            yield* Effect.promise(() => route.continue())
          })
          yield* Effect.promise(() =>
            context.route("**/*", (route) => Effect.runPromiseWith(services)(routeRead(route)))
          )
          const page = yield* Effect.promise(() => context.newPage())
          yield* attach(page)
          yield* Effect.promise(() => page.goto(parent))
          yield* Effect.promise(() =>
            page.frameLocator("iframe").getByText("opened ready subscribed", { exact: true }).waitFor({ timeout: 8000 })
          )
        })
      })
      expect(peer).toEqual(["subscribe"])
      expect(manifest.files).toHaveLength(2)
      const [harEntry, entry] = manifest.files
      assertTrue(harEntry !== undefined)
      assertTrue(entry !== undefined)
      const saved = yield* fs.readFileString(entry.path)
      const digest = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(saved)))
      expect(entry.sha256).toBe(Hex.encode(new Uint8Array(digest)))
      expect(saved).not.toContain(privateMarker)
      expect(saved).not.toContain("/private")
      const lines = Str.split(Str.trimEnd(saved), "\n")
      const captured = yield* Effect.forEach(lines, (line) => RecordedRowFromJson.decodeEffect(line), {
        concurrency: 1
      })
      expect(A.map(captured, (item) => [item.kind, item.data])).toEqual([
        ["EventSource", "opened"],
        ["EventSource", "ready"],
        ["SocketSent", peer[0]],
        ["SocketReceived", reply]
      ])
      expect(A.map(captured, (item) => item.url)).toEqual([
        childUrl.origin + "/events",
        childUrl.origin + "/events",
        "ws://" + childUrl.host + feed,
        "ws://" + childUrl.host + feed
      ])
      const paths = yield* Path.Path
      const report = yield* fs.readFileString(paths.join(paths.dirname(entry.path), "manifest.json"))
      const diskManifest = yield* CaptureManifest.FromJson.decodeEffect(report)
      expect(diskManifest).toEqual(manifest)
      const savedHar = yield* fs.readFileString(harEntry.path)
      const harDigest = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(savedHar)))
      expect(harEntry.sha256).toBe(Hex.encode(new Uint8Array(harDigest)))
      const har = yield* RecordedHarFromJson.decodeEffect(savedHar)
      expect(savedHar).toContain(childUrl.origin + "/events")
      expect(savedHar).not.toContain(privateMarker)
      const source = {
        target,
        targetDirectory: homedir(),
        manifestPath: paths.join(paths.dirname(entry.path), "manifest.json"),
        inventory: yield* JsonValue.FromJson.encodeEffect({ secrets: [privateMarker] })
      }
      const verified = yield* readManifestInput(source)
      expect(verified.har).toEqual(har)
      expect(verified.streams).toEqual([saved])
      const bundle = yield* scrub(verified)
      expect(bundle).toContain("subscribed")
      expect(saved).toContain("fixture-frame-token")
      expect(saved).toContain("fixture-signed-socket")
      expect(Str.includes(bundle, "fixture-frame-token")).toBe(false)
      expect(Str.includes(bundle, "fixture-signed-socket")).toBe(false)
      const wrongTarget = yield* Effect.result(
        readManifestInput({ ...source, target: Target.make(Struct.assign(target, { id: "another-fixture" })) })
      )
      expect(wrongTarget).toEqual(Result.fail("Capture manifest belongs to another target."))
      yield* fs.writeFileString(entry.path, saved + "changed after recording")
      const changed = yield* Effect.result(readManifestInput(source))
      expect(changed).toEqual(Result.fail("Capture artifact SHA-256 differs from the manifest."))
      const abortedRaw = paths.join(raw, "aborted")
      const interrupted = yield* Effect.result(
        recordNetwork({
          context,
          target: Target.make(Struct.assign(target, { folders: { ...target.folders, raw: abortedRaw } })),
          targetDirectory: homedir(),
          during: () => Effect.fail("session stopped")
        })
      )
      expect(interrupted).toEqual(Result.fail("session stopped"))
      const runs = yield* fs.readDirectory(abortedRaw)
      expect(runs).toHaveLength(1)
      const [stopped] = runs
      assertTrue(stopped !== undefined)
      const partial = yield* fs.readDirectory(paths.join(abortedRaw, stopped))
      expect(A.sort(partial, Order.String)).toEqual(["incomplete-outbound.har", "incomplete.har", "incomplete.jsonl"])
    }, Effect.scoped),
    { timeout: 15000 }
  )
})

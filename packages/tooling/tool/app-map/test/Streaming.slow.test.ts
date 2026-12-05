/**
 * The two-origin stream fixture exercises the installed browser and records the ordered events of an ordinary read.
 *
 * @packageDocumentation
 */

import type { RequestListener } from "node:http"
import { createServer } from "node:http"

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"

import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import { Decision } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { RecordList, Target } from "../src/Target.schema.ts"

const events = ["opened", "ready"]

const originFor = Effect.fn("Streaming.originFor")(function* (
  respond: RequestListener
): Effect.fn.Return<string, Error, Scope.Scope> {
  const server = createServer(respond)
  yield* Effect.addFinalizer(() =>
    Effect.promise(
      () =>
        new Promise<void>((resolve) => {
          server.close(() => resolve())
          server.closeAllConnections()
        })
    )
  )
  yield* Effect.tryPromise(
    () =>
      new Promise<void>((resolve, reject) => {
        server.once("error", reject)
        server.listen(0, "127.0.0.1", () => {
          server.removeListener("error", reject)
          resolve()
        })
      })
  )
  const address = server.address()
  if (address === null || typeof address === "string") return yield* Effect.fail(new Error("Missing fixture port"))
  return "http://127.0.0.1:" + address.port
})

layer(NodeServices.layer)("streaming fixture", (it) => {
  it.effect(
    "reads the fixture's ordered events in a cross-origin frame",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Error | ReadonlyArray<string>,
      FileSystem.FileSystem | Scope.Scope
    > {
      const stream = yield* originFor((req, res) => {
        if (req.url === "/events") {
          res.writeHead(200, { "Content-Type": "text/event-stream" })
          for (const word of events) res.write("data: " + word + "\n\n")
          res.end()
          return
        }
        res.writeHead(200, { "Content-Type": "text/html" })
        res.end(`<output></output><script>
        const stream = new EventSource("/events")
        stream.onmessage = ({ data }) => {
          document.querySelector("output").append(data + " ")
          if (data === "ready") stream.close()
        }
      </script>`)
      })
      const origin = yield* originFor((_req, res) => {
        res.writeHead(200, { "Content-Type": "text/html" })
        res.end('<iframe title="Stream" src="' + stream + '/"></iframe>')
      })
      const fs = yield* FileSystem.FileSystem
      const executablePath = yield* findSystemChrome((path) => fs.exists(path).pipe(Effect.orElseSucceed(() => false)))
      const browser = yield* Effect.acquireRelease(
        Effect.tryPromise(() => chromium.launch({ executablePath })),
        (opened) => Effect.promise(() => opened.close())
      )
      yield* Effect.tryPromise(async () => {
        const context = await browser.newContext({ serviceWorkers: "block" })
        const target = Target.make({
          id: "loopback-stream",
          hosts: [new URL(origin).host, new URL(stream).host],
          apiHost: new URL(stream).host,
          graphqlPaths: [],
          denyPaths: [],
          rules: [],
          pace: { requestsPerMinute: 30, actionIntervalMs: 1000 },
          capture: { denyRoutes: [], denyDialogs: [], maskFields: [] },
          components: [],
          secrets: [],
          folders: { raw: "unused", lock: "unused", map: "unused" }
        })
        const records = RecordList.make({ target: target.id, entries: [] })
        let apiReads = 0
        await context.route("**/*", async (route) => {
          const request = route.request()
          const body = request.postData()
          const req = GuardRequest.make({
            url: request.url(),
            method: request.method(),
            headers: await request.allHeaders(),
            socket: false,
            apiRequestsLastMinute: apiReads,
            ...(body === null ? {} : { body })
          })
          if (!Decision.guards.Pass(guard({ target, records, req }))) return route.abort("blockedbyclient")
          if (new URL(req.url).host === target.apiHost) apiReads += 1
          return route.continue()
        })
        const page = await context.newPage()
        const session = await context.newCDPSession(page)
        const received: Array<string> = []
        session.on("Network.eventSourceMessageReceived", (event) => received.push(event.data))
        await session.send("Network.enable")
        await page.goto(origin)
        await page.frameLocator("iframe").getByText("opened ready", { exact: true }).waitFor()
        expect(received).toEqual(events)
      })
    }, Effect.scoped)
  )
})

/**
 * The two-origin stream fixture exercises the installed browser and records the ordered events of an ordinary read.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"

import { Decision } from "../src/Guard.rules.ts"
import { GuardRequest } from "../src/Guard.schema.ts"
import { guard } from "../src/RequestGuard.rules.ts"
import { RecordList, Target } from "../src/Target.schema.ts"
import { fixtureBrowser } from "./fixtures/Browser.fixture.ts"
import { originFor } from "./fixtures/Loopback.fixture.ts"

const events = ["opened", "ready"]

layer(NodeServices.layer)("streaming fixture", (it) => {
  for (const site of ["same-site", "cross-site"])
    it.effect(
      "reads the ordered events in a " + site + " frame",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Error | string | ReadonlyArray<string> | PlatformError.PlatformError,
        FileSystem.FileSystem | Path.Path | Scope.Scope
      > {
        const frameOrigin = yield* originFor((req, res) => {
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
        const frameUrl = new URL(frameOrigin)
        if (site === "cross-site") frameUrl.hostname = "localhost"
        const stream = frameUrl.origin
        const origin = yield* originFor((_req, res) => {
          res.writeHead(200, { "Content-Type": "text/html" })
          res.end('<iframe title="Stream" src="' + stream + '/"></iframe>')
        })
        const { context } = yield* fixtureBrowser()
        yield* Effect.tryPromise(async () => {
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
          const received: Array<string> = []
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
            if (site === "cross-site" && request.resourceType() === "eventsource") {
              const reader = await context.newCDPSession(request.frame())
              reader.on("Network.eventSourceMessageReceived", (event) => received.push(event.data))
              await reader.send("Network.enable")
            }
            return route.continue()
          })
          const page = await context.newPage()
          if (site === "same-site") {
            const reader = await context.newCDPSession(page)
            reader.on("Network.eventSourceMessageReceived", (event) => received.push(event.data))
            await reader.send("Network.enable")
          }
          await page.goto(origin)
          await page.frameLocator("iframe").getByText("opened ready", { exact: true }).waitFor()
          expect(received).toEqual(events)
        })
      }, Effect.scoped)
    )
})

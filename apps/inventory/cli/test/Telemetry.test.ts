/**
 * Prove the lifecycle at the app's CLI boundary with a project-scoped Docker and an HTTPS proxy.
 *
 * @packageDocumentation
 */
import { describe, expect, it } from "@effect/vitest"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { App, type AppShape } from "../src/App.service.ts"
import { CommandFailed, ToolUnstarted } from "../src/Cli.errors.ts"
import { localProxy } from "../src/commands/Dev/LocalProxy.service.ts"
import { down, up } from "../src/commands/Telemetry/Telemetry.command.ts"
import { noDocker } from "../src/commands/Telemetry/Telemetry.rules.ts"
import { publishedPort, telemetryBinding } from "../src/commands/Telemetry/TelemetryBinding.service.ts"
import { ranIn } from "./support/folder.ts"

const answering = HttpClient.make((request) =>
  Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })))
)

describe("private telemetry", () => {
  it.effect(
    "refuses Docker endpoints other than a loopback TCP port",
    Effect.fnUntraced(function* () {
      for (const endpoint of ["0.0.0.0:4567", "127.0.0.1:0", "127.0.0.1:70000", "", "127.0.0.1:54\n127.0.0.1:55"]) {
        const parsed = yield* Effect.result(publishedPort(endpoint))
        expect(Result.isFailure(parsed)).toBe(true)
      }
      const port = yield* publishedPort("127.0.0.1:41532\n")
      expect(port).toBe(41532)
    })
  )

  it.effect(
    "publishes the discovered collector only after readiness and releases the same project",
    Effect.fnUntraced(function* () {
      const ran = MutableRef.make<Array<ReadonlyArray<string>>>([])
      const run = Effect.gen(function* () {
        const app = yield* App
        return yield* Effect.gen(function* () {
          const proxy = yield* localProxy
          const binding = yield* telemetryBinding
          yield* up()
          const published = yield* binding.read
          expect(published).toEqual(O.some(40002))
          yield* down()
          const stopped = yield* binding.read
          expect(stopped).toEqual(O.none())
          const base = ["compose", "-p", proxy.name("inventory-telemetry"), "-f", app.file("telemetry", "compose.yaml")]
          expect(MutableRef.get(ran)).toContainEqual([...base, "up", "-d"])
          expect(MutableRef.get(ran)).toContainEqual([...base, "down", "--volumes"])
          expect(MutableRef.get(ran)).toContainEqual(["alias", proxy.name("grafana"), "40001"])
        }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: app.dir })))
      }).pipe(Effect.provideService(HttpClient.HttpClient, answering))
      const result = yield* ranIn({
        tree: {},
        run,
        tools: Effect.fnUntraced(function* (root) {
          const fs = yield* FileSystem.FileSystem
          const capture: AppShape["capture"] = Effect.fnUntraced(function* (tool) {
            MutableRef.get(ran).push(tool.args)
            if (tool.command === "flock")
              yield* fs.writeFileString(root + "/.local/state/inventory-portless/proxy.port", "2443").pipe(Effect.orDie)
            const last = tool.args.at(-1)
            const stdout =
              tool.command === "curl"
                ? "1"
                : last === "3000"
                  ? "127.0.0.1:40001"
                  : last === "4318"
                    ? "127.0.0.1:40002"
                    : "127.0.0.1:40003"
            return { stdout, stderr: "", code: 0 }
          })
          return { capture }
        })
      })
      expect(result.result).toEqual(Result.succeed(undefined))
    })
  )

  it.effect(
    "explains missing Docker on teardown",
    Effect.fnUntraced(function* () {
      const result = yield* ranIn({
        tree: {},
        env: { HOME: "/unused" },
        run: down(),
        tools: () =>
          Effect.succeed({
            capture: (tool) =>
              tool.command === "docker"
                ? Effect.fail(ToolUnstarted.make({ tool: "docker", reason: "ENOENT" }))
                : Effect.succeed({ code: 0, stdout: "", stderr: "" })
          })
      })
      expect(result.result).toEqual(Result.fail(CommandFailed.make({ message: noDocker })))
    })
  )
})

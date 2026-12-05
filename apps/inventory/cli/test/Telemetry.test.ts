/**
 * Prove project-scoped startup and teardown, including the live route and the exporter's lease.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { App, type AppShape, type ToolAnswer, type ToolRun } from "../src/App.service.ts"
import { CommandFailed, ToolUnstarted } from "../src/Cli.errors.ts"
import { localProxy } from "../src/commands/Dev/LocalProxy.service.ts"
import { telemetryCommand } from "../src/commands/Telemetry/Telemetry.command.ts"
import { noDocker } from "../src/commands/Telemetry/Telemetry.rules.ts"
import {
  bindingChangedExit,
  publishedPort,
  telemetryBinding
} from "../src/commands/Telemetry/TelemetryBinding.service.ts"
import { cliOf, ranIn } from "./support/folder.ts"

const telemetry = cliOf(telemetryCommand)
const answering = HttpClient.make((request) =>
  Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })))
)

const inLockedChild = Effect.fnUntraced(function* (): Effect.fn.Return<ConfigProvider.ConfigProvider, never, App> {
  const app = yield* App
  return ConfigProvider.fromUnknown({
    HOME: app.dir,
    INVENTORY_TELEMETRY_LOCK: app.file(".wrangler", "private-telemetry", "lifecycle.lock")
  })
})

describe("private telemetry", () => {
  it.effect(
    "refuses Docker endpoints other than positive decimal loopback TCP ports",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CommandFailed> {
      for (const endpoint of [
        "0.0.0.0:4567",
        "127.0.0.1:0",
        "127.0.0.1:70000",
        "127.0.0.1:0x50",
        "127.0.0.1:8e1",
        "127.0.0.1:",
        "",
        "127.0.0.1:54\n127.0.0.1:55"
      ]) {
        const parsed = yield* Effect.result(publishedPort(endpoint))
        expect(Result.isFailure(parsed)).toBe(true)
      }
      const port = yield* publishedPort("127.0.0.1:41532\n")
      expect(port).toBe(41532)
    })
  )

  it.live(
    "through the CLI, waits for the lease and live route before touching Docker or publishing the binding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const ran = MutableRef.make(A.empty<ToolRun>())
      const routePort = MutableRef.make(O.none<number>())
      const routeProbes = MutableRef.make(0)
      const result = yield* ranIn({
        tree: {},
        run: Effect.gen(function* () {
          const app = yield* App
          const config = yield* inLockedChild()
          yield* Effect.gen(function* () {
            const proxy = yield* localProxy
            const binding = yield* telemetryBinding
            yield* binding.write(40099)
            yield* telemetry(["telemetry", "up"])
            const started = yield* binding.read
            expect(started).toEqual(O.some(40002))
            yield* telemetry(["telemetry", "down"])
            const stopped = yield* binding.read
            expect(stopped).toEqual(O.none())
            const base = [
              "compose",
              "-p",
              proxy.name("inventory-telemetry"),
              "-f",
              app.file("telemetry", "compose.yaml")
            ]
            const calls = A.map(MutableRef.get(ran), (tool) => tool.args)
            expect(calls).toContainEqual([...base, "up", "-d"])
            expect(calls).toContainEqual([...base, "down", "--volumes"])
            expect(calls).toContainEqual(["alias", proxy.name("grafana"), "40001"])
            expect(MutableRef.get(routeProbes)).toBe(2)
          }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, config))
        }).pipe(Effect.provideService(HttpClient.HttpClient, answering)),
        tools: Effect.fnUntraced(function* (root): Effect.fn.Return<Partial<AppShape>, never, FileSystem.FileSystem> {
          const fs = yield* FileSystem.FileSystem
          const capture: AppShape["capture"] = Effect.fnUntraced(function* (
            tool
          ): Effect.fn.Return<ToolAnswer, PlatformError.PlatformError> {
            MutableRef.update(ran, A.append(tool))
            const receipt = root + "/.wrangler/private-telemetry/http-port"
            if (tool.command === "flock" && tool.args[0] === "--exclusive") {
              const exists = yield* fs.exists(receipt)
              expect(exists).toBe(false)
            } else if (tool.command === "flock") {
              yield* fs.writeFileString(root + "/.local/state/inventory-portless/proxy.port", "2443")
            }
            const last = tool.args.at(-1)
            if (tool.args[0] === "alias") {
              MutableRef.set(routePort, tool.args[1] === "--remove" ? O.none() : O.some(40001))
              MutableRef.set(routeProbes, 0)
            }
            if (tool.command === "curl" && Str.endsWith("/api/health")(last ?? "")) {
              expect(tool.args).toContain("\n%{http_code} %header{x-portless}")
              const count = MutableRef.updateAndGet(routeProbes, (value) => value + 1)
              const exists = yield* fs.exists(receipt)
              expect(exists).toBe(false)
              const hasAlias = routePort.pipe(MutableRef.get, O.isSome)
              const stdout =
                count === 1 ? "\n502 1" : hasAlias ? "\n200 1" : "No app registered for <strong>grafana</strong>\n404 1"
              return { stdout, stderr: "", code: 0 }
            }
            if (tool.command === "docker" && (last === "-d" || last === "--volumes")) {
              expect(MutableRef.get(routeProbes)).toBe(2)
              const exists = yield* fs.exists(receipt)
              expect(exists).toBe(false)
            }
            const stdout =
              tool.command === "curl"
                ? "1"
                : last === "3000"
                  ? "127.0.0.1:40001"
                  : last === "4318"
                    ? "127.0.0.1:40002"
                    : "127.0.0.1:40003"
            return { stdout, stderr: "", code: 0 }
          }, Effect.orDie)
          return { capture, installed: () => Effect.succeed("portless") }
        })
      })
      expect(result.result).toEqual(Result.succeed(undefined))
    })
  )

  it.effect(
    "keeps Docker running if an exporter holds its lease",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const result = yield* ranIn({
        tree: { ".wrangler/private-telemetry/http-port": "40002" },
        run: Effect.gen(function* () {
          const config = yield* inLockedChild()
          yield* telemetry(["telemetry", "down"]).pipe(Effect.provideService(ConfigProvider.ConfigProvider, config))
        }).pipe(Effect.provideService(HttpClient.HttpClient, answering)),
        tools: () =>
          Effect.succeed({
            capture: (tool) =>
              Effect.sync(() => {
                expect(tool.command).toBe("flock")
                expect(tool.args[0]).toBe("--exclusive")
                return { code: 1, stdout: "", stderr: "" }
              })
          })
      })
      expect(result.result).toEqual(
        Result.fail(
          CommandFailed.make({
            message: "The Inventory Workers did not release this checkout’s collector. Docker was left running. "
          })
        )
      )
    })
  )

  it.effect(
    "explains missing Docker on teardown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const result = yield* ranIn({
        tree: {},
        run: Effect.gen(function* () {
          const config = yield* inLockedChild()
          yield* telemetry(["telemetry", "down"]).pipe(Effect.provideService(ConfigProvider.ConfigProvider, config))
        }).pipe(Effect.provideService(HttpClient.HttpClient, answering)),
        tools: () =>
          Effect.succeed({
            installed: () => Effect.succeed("portless"),
            capture: (tool) =>
              tool.command === "docker"
                ? Effect.fail(ToolUnstarted.make({ tool: "docker", reason: "ENOENT" }))
                : Effect.succeed({ code: tool.command === "curl" ? 7 : 0, stdout: "", stderr: "" })
          })
      })
      expect(result.result).toEqual(Result.fail(CommandFailed.make({ message: noDocker })))
    })
  )

  it.effect(
    "checks the real flock boundary and never adopts a port published by another project",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const result = yield* ranIn({
        tree: {
          docker: `#!/bin/sh
[ "$3" = "own-test-project" ] || exit 1
if [ "$6" = ps ]; then
  if [ "$VALID_COLLECTOR" = 1 ]; then printf '%s\\n' owned-container; fi
  exit 0
fi
printf '%s\\n' 127.0.0.1:40002
`
        },
        run: Effect.gen(function* () {
          const app = yield* App
          const fs = yield* FileSystem.FileSystem
          yield* fs.chmod(app.file("docker"), 0o700)
          const binding = yield* telemetryBinding
          yield* binding.prepare
          const receipt = app.file(".wrangler", "private-telemetry", "http-port")
          for (const invalid of ["", "0", "40002 ", "8e1"]) {
            yield* fs.writeFileString(receipt, invalid)
            const port = yield* binding.read
            expect(port).toEqual(O.none())
          }
          yield* binding.write(40002)
          const command = binding.withLease({
            port: 40002,
            project: "own-test-project",
            command: "sh",
            args: ["-c", 'printf "%s" "$INVENTORY_MANAGED_OTLP_PORT"']
          })
          const env = { PATH: app.dir + ":/usr/bin:/bin", INVENTORY_MANAGED_OTLP_PORT: "40002" }
          const unavailable = yield* app.capture({ ...command, env })
          expect(unavailable.stdout).toBe("0")
          const available = yield* app.capture({ ...command, env: { ...env, VALID_COLLECTOR: "1" } })
          expect(available.stdout).toBe("40002")
          const hold = binding.withLease({
            port: 40002,
            project: "own-test-project",
            command: "sh",
            args: ["-c", 'printf ready; while [ ! -e "$1" ]; do sleep 0.05; done', "exporter-stub", app.file("release")]
          })
          yield* Effect.scoped(
            Effect.gen(function* () {
              const process = yield* app.running({ ...hold, env: { ...env, VALID_COLLECTOR: "1" } })
              const ready = yield* Stream.runHead(process.said)
              expect(ready).toEqual(O.some("ready"))
              const competing = yield* app.capture({
                command: "flock",
                args: [
                  "--exclusive",
                  "--nonblock",
                  app.file(".wrangler", "private-telemetry", "exporter.lock"),
                  "true"
                ],
                env: {}
              })
              expect(competing.code).toBe(1)
              yield* fs.writeFileString(app.file("release"), "")
              const exited = yield* process.exited
              expect(exited).toBe(0)
            })
          )
          yield* binding.drain()
          const stale = yield* app.capture({ ...command, env })
          expect(stale.code).toBe(bindingChangedExit)
          expect(stale.stdout).toBe("")
        })
      })
      expect(result.result).toEqual(Result.succeed(undefined))
    })
  )
})

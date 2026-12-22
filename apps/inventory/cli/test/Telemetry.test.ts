/**
 * Prove project-scoped startup and teardown, including the live route and the exporter's lease.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertFailure, assertSuccess } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { CommandOutput } from "@alchemy.run/docker/Docker"
import { Docker, dockerLive } from "@alchemy.run/docker/Docker"

import { Invariant } from "@inventory/kernel/Invariant"

import type { AppShape, ToolAnswer, ToolRun } from "../src/App.service.ts"
import { App } from "../src/App.service.ts"
import { CommandFailed } from "../src/Cli.errors.ts"
import { localProxy } from "../src/commands/Dev/LocalProxy.service.ts"
import { telemetryCommand } from "../src/commands/Telemetry/Telemetry.command.ts"
import { noDocker } from "../src/commands/Telemetry/Telemetry.rules.ts"
import {
  bindingChangedExit,
  publishedPort,
  telemetryBinding
} from "../src/commands/Telemetry/TelemetryBinding.service.ts"
import { cliOf, ranIn } from "./support/folder.ts"

const withDocker = (run: (typeof Docker.Service)["run"]) =>
  Effect.provideServiceEffect(
    Docker,
    Layer.build(dockerLive()).pipe(
      Effect.map(Context.get(Docker)),
      Effect.map((client) => Docker.of({ ...client, run })),
      Effect.scoped
    )
  )

const missingDocker = () =>
  Effect.fail(PlatformError.systemError({ _tag: "NotFound", module: "ChildProcess", method: "spawn" }))

const output = (stdout: string): CommandOutput => ({ exitCode: ChildProcessSpawner.ExitCode(0), stdout, stderr: "" })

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
  const requests = ["GET http://127.0.0.1:40100/api/health", "POST http://127.0.0.1:40101/v1/traces"]
  for (const { scenario, message, count } of [
    { scenario: "healthy", message: "Telemetry is up.", count: 2 },
    { scenario: "stopped", message: "container is stopped or absent", count: 0 },
    { scenario: "grafana", message: "Grafana failed", count: 1 },
    { scenario: "collector", message: "collector failed", count: 2 },
    { scenario: "missing Docker", message: noDocker, count: 0 },
    { scenario: "daemon", message: "daemon unavailable", count: 0 }
  ] as const) {
    it.effect(
      `checks status without changing the stack when the scenario is ${scenario}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
        const probes = MutableRef.make(A.empty<string>())
        const http = HttpClient.make((request) => {
          MutableRef.update(probes, A.append(`${request.method} ${request.url}`))
          const failed = scenario === (request.method === "GET" ? "grafana" : "collector")
          return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null, { status: failed ? 503 : 200 })))
        })
        const result = yield* ranIn({
          tree: {},
          env: { HOME: "/tmp" },
          run: Effect.gen(function* () {
            const app = yield* App
            const proxy = yield* localProxy
            const base = [
              "compose",
              "-p",
              proxy.name("inventory-telemetry"),
              "-f",
              app.file("telemetry", "compose.yaml")
            ]
            const docker = Effect.fn("test.docker")(function* (
              args: Array<string>
            ): Effect.fn.Return<CommandOutput, PlatformError.PlatformError> {
              if (A.last(args).pipe(O.contains("3000"))) {
                expect(args).toEqual([...base, "port", "lgtm", "3000"])
                return output("127.0.0.1:40100")
              }
              if (A.last(args).pipe(O.contains("4318"))) {
                expect(args).toEqual([...base, "port", "lgtm", "4318"])
                return output("127.0.0.1:40101")
              }
              expect(args).toEqual([...base, "ps", "--status", "running", "--services", "lgtm"])
              if (scenario === "missing Docker") return yield* missingDocker()
              if (scenario === "daemon")
                return {
                  exitCode: ChildProcessSpawner.ExitCode(1),
                  stdout: "",
                  stderr: "daemon unavailable"
                }
              return output(scenario === "stopped" ? "" : "lgtm\n")
            })
            yield* telemetry(["telemetry", "status"]).pipe(withDocker(docker))
          }).pipe(Effect.provideService(HttpClient.HttpClient, http))
        })
        assertSuccess(result.result, undefined)
        const text = A.join(result.out, " ")
        expect(text).toContain(message)
        if (scenario !== "healthy") expect(text).toContain("Telemetry is not up.")
        expect(MutableRef.get(probes)).toEqual(A.take(requests, count))
      })
    )
  }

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
        assertFailure(
          parsed,
          CommandFailed.make({ message: "Docker did not report one published IPv4 loopback port." })
        )
      }
      const port = yield* publishedPort("127.0.0.1:41532\n")
      expect(port).toBe(41532)
    })
  )

  it.live(
    "through the CLI, waits for the lease and live route before touching Docker or publishing the binding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const ran = MutableRef.make(A.empty<ReadonlyArray<string>>())
      const checkWithdrawn = ({ fs, root }: { readonly fs: FileSystem.FileSystem; readonly root: string }) =>
        fs
          .exists(root + "/.wrangler/private-telemetry/http-port")
          .pipe(Effect.tap((exists) => Effect.sync(() => expect(exists).toBe(false))))
      const routePort = MutableRef.make(O.none<number>())
      const routeProbes = MutableRef.make(0)
      const result = yield* ranIn({
        tree: {},
        run: Effect.gen(function* () {
          const app = yield* App
          const fs = yield* FileSystem.FileSystem
          const withdrawn = checkWithdrawn({ fs, root: app.dir })
          const docker = Effect.fn("test.docker")(function* (
            args: Array<string>
          ): Effect.fn.Return<CommandOutput, PlatformError.PlatformError> {
            MutableRef.update(ran, A.append(args))
            const last = A.last(args).pipe(O.getOrElse(() => ""))
            if (last === "-d" || last === "--volumes") {
              expect(MutableRef.get(routeProbes)).toBe(2)
              yield* withdrawn
              return output("")
            }
            const ports: R.ReadonlyRecord<string, string> = { "3000": "40001", "4318": "40002", "4317": "40003" }
            const native = R.get(ports, last).pipe(O.getOrElse(() => expect.unreachable("unknown container port")))
            return output("127.0.0.1:" + native)
          })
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
            const calls = MutableRef.get(ran)
            expect(calls).toContainEqual([...base, "up", "-d"])
            expect(calls).toContainEqual([...base, "down", "--volumes"])
            expect(calls).toContainEqual(["alias", proxy.name("grafana"), "40001"])
            expect(MutableRef.get(routeProbes)).toBe(2)
          }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, config), withDocker(docker))
        }).pipe(Effect.provideService(HttpClient.HttpClient, answering)),
        tools: Effect.fnUntraced(function* (root): Effect.fn.Return<Partial<AppShape>, never, FileSystem.FileSystem> {
          const fs = yield* FileSystem.FileSystem
          const withdrawn = checkWithdrawn({ fs, root })
          const lock = (tool: ToolRun) =>
            tool.args[0] === "--exclusive"
              ? withdrawn.pipe(Effect.as(""))
              : fs.writeFileString(root + "/.local/state/inventory-portless/proxy.port", "2443").pipe(Effect.as(""))
          const curl = Effect.fnUntraced(function* (
            tool: ToolRun
          ): Effect.fn.Return<string, PlatformError.PlatformError> {
            if (!Str.endsWith("/api/health")(A.last(tool.args).pipe(O.getOrElse(() => "")))) return "1"
            expect(tool.args).toContain("--header=Accept: text/html")
            expect(tool.args).toContain("\n%{http_code} %header{x-portless}")
            yield* withdrawn
            const count = MutableRef.updateAndGet(routeProbes, Num.increment)
            if (count === 1) return "\n502 1"
            return routePort.pipe(MutableRef.get, O.isSome)
              ? "\n200 1"
              : "No app registered for <strong>grafana</strong>\n404 1"
          })
          const alias = (tool: ToolRun) =>
            Effect.sync(() => {
              expect(tool.args[0]).toBe("alias")
              MutableRef.set(routePort, tool.args[1] === "--remove" ? O.none() : O.some(40001))
              MutableRef.set(routeProbes, 0)
              return ""
            })
          const capture: AppShape["capture"] = Effect.fnUntraced(function* (
            tool
          ): Effect.fn.Return<ToolAnswer, PlatformError.PlatformError> {
            MutableRef.update(ran, A.append(tool.args))
            const commands: R.ReadonlyRecord<
              string,
              (input: ToolRun) => Effect.Effect<string, PlatformError.PlatformError>
            > = { flock: lock, curl, portless: alias }
            const run = R.get(commands, tool.command).pipe(O.getOrElse(() => expect.unreachable("unknown tool")))
            return { stdout: yield* run(tool), stderr: "", code: 0 }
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
          yield* telemetry(["telemetry", "down"]).pipe(
            Effect.provideService(ConfigProvider.ConfigProvider, config),
            withDocker(() => Effect.die(Invariant.make({ message: "Docker ran while the lease was held" })))
          )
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

  const teardown = ({
    run,
    message
  }: {
    readonly run: (typeof Docker.Service)["run"]
    readonly message: (project: string) => string
  }) =>
    ranIn({
      tree: {},
      run: Effect.gen(function* () {
        const config = yield* inLockedChild()
        yield* Effect.gen(function* () {
          const proxy = yield* localProxy
          const result = yield* telemetry(["telemetry", "down"]).pipe(Effect.result)
          expect(result).toEqual(
            Result.fail(CommandFailed.make({ message: message(proxy.name("inventory-telemetry")) }))
          )
        }).pipe(Effect.provideService(ConfigProvider.ConfigProvider, config))
      }).pipe(Effect.provideService(HttpClient.HttpClient, answering), withDocker(run)),
      tools: () =>
        Effect.succeed({
          installed: () => Effect.succeed("portless"),
          capture: (tool) => Effect.succeed({ code: tool.command === "curl" ? 7 : 0, stdout: "", stderr: "" })
        })
    })

  it.effect(
    "explains missing Docker on teardown",
    Effect.fn("test.missingDocker")(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const result = yield* teardown({
        run: missingDocker,
        message: () => noDocker
      })
      expect(result.result).toEqual(Result.succeed(undefined))
    })
  )

  it.effect(
    "names the project and reports Compose stderr on a non-zero exit",
    Effect.fn("test.composeFailure")(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const result = yield* teardown({
        run: () =>
          Effect.succeed({ exitCode: ChildProcessSpawner.ExitCode(1), stdout: "", stderr: "  daemon unavailable\n" }),
        message: (project) => `Docker Compose failed for ${project}. daemon unavailable`
      })
      expect(result.result).toEqual(Result.succeed(undefined))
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
          const available = yield* app.capture({ ...command, env: R.set(env, "VALID_COLLECTOR", "1") })
          expect(available.stdout).toBe("40002")
          const hold = binding.withLease({
            port: 40002,
            project: "own-test-project",
            command: "sh",
            args: ["-c", 'printf ready; while [ ! -e "$1" ]; do sleep 0.05; done', "exporter-stub", app.file("release")]
          })
          yield* Effect.scoped(
            Effect.gen(function* () {
              const process = yield* app.running({ ...hold, env: R.set(env, "VALID_COLLECTOR", "1") })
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

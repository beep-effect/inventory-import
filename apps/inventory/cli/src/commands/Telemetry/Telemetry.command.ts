/**
 * The optional telemetry stack (the telemetry folder's compose file): Grafana's otel-lgtm image, in Docker.
 * Start and stop the checkout's project and its Grafana alias. Publish a collector binding once ready.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Schedule from "effect/Schedule"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { Docker } from "@alchemy.run/docker/Docker"

import type { ToolAnswer } from "../../App.service.ts"
import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed, ToolExited } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { localProxy } from "../Dev/LocalProxy.service.ts"
import type { TelemetryPorts } from "./Telemetry.rules.ts"
import { composeArgs, noAnswer, noDocker, runningText, stopped } from "./Telemetry.rules.ts"
import { publishedPort, telemetryBinding } from "./TelemetryBinding.service.ts"

type LifecycleError = CommandFailed | ToolUnstarted | Config.ConfigError | PlatformError.PlatformError
type LifecycleServices = App | Docker | FileSystem.FileSystem | Path.Path

const projectTools = Effect.gen(function* () {
  const app = yield* App
  const client = yield* Docker
  const proxy = yield* localProxy
  const project = proxy.name("inventory-telemetry")
  const base = composeArgs({ file: app.file("telemetry", "compose.yaml"), project })
  const docker = Effect.fn("telemetry.docker")(function* (
    words: ReadonlyArray<string>
  ): Effect.fn.Return<string, CommandFailed> {
    const result = yield* client
      .run([...base, ...words])
      .pipe(Effect.mapError(() => CommandFailed.make({ message: noDocker })))
    if (result.exitCode !== 0)
      return yield* CommandFailed.make({ message: `Docker Compose failed for ${project}. ${Str.trim(result.stderr)}` })
    return result.stdout
  })
  const grafanaName = proxy.name("grafana")
  const grafana = proxy.origin("grafana")
  const alias = Effect.fn("telemetry.alias")(function* (
    port: O.Option<number>
  ): Effect.fn.Return<void, CommandFailed | ToolUnstarted> {
    const words = O.isSome(port) ? [grafanaName, String(port.value)] : ["--remove", grafanaName]
    const cli = yield* app.installed(".bin/portless")
    const result = yield* app.capture({ command: cli, args: ["alias", ...words], env: proxy.env })
    if (result.code !== 0 && !(O.isNone(port) && Str.includes("No alias found")(result.stderr))) {
      return yield* CommandFailed.make({
        message: `Could not update the checkout’s Grafana route. ${Str.trim(result.stderr)}`
      })
    }
  })
  const port = (internal: string): Effect.Effect<number, CommandFailed> =>
    docker(["port", "lgtm", internal]).pipe(Effect.flatMap(publishedPort))
  const route = app.capture({
    command: "curl",
    args: [
      "--disable",
      "--silent",
      "--show-error",
      "--noproxy",
      "*",
      "--ipv4",
      "--max-time",
      "3",
      "--header=Accept: text/html",
      "--write-out",
      "\n%{http_code} %header{x-portless}",
      `${grafana}/api/health`
    ],
    env: {}
  })
  const awaitRoute = Effect.fn("telemetry.awaitRoute")(function* ({
    predicate,
    message
  }: {
    readonly predicate: (response: ToolAnswer) => boolean
    readonly message: string
  }): Effect.fn.Return<void, CommandFailed | ToolUnstarted> {
    const confirmed = yield* route.pipe(
      Effect.map(predicate),
      Effect.repeat({ schedule: Schedule.spaced("200 millis"), until: (ok) => ok }),
      Effect.timeoutOption("10 seconds")
    )
    if (!O.contains(confirmed, true)) return yield* CommandFailed.make({ message })
  })
  const removeRoute = Effect.fn("telemetry.removeRoute")(function* (): Effect.fn.Return<
    void,
    CommandFailed | ToolUnstarted
  > {
    yield* alias(O.none())
    // Portless updates its live router asynchronously after updating the alias store.
    yield* awaitRoute({
      predicate: (result) =>
        result.code === 7 ||
        (result.code === 0 &&
          Str.endsWith("\n404 1")(result.stdout) &&
          Str.includes("No app registered for <strong>")(result.stdout)),
      message: "The HTTPS proxy did not release this checkout’s Grafana route. Docker was left running."
    })
  })
  const publishRoute = Effect.fn("telemetry.publishRoute")(function* (
    grafanaPort: number
  ): Effect.fn.Return<void, CommandFailed | ToolUnstarted> {
    yield* alias(O.some(grafanaPort))
    yield* awaitRoute({
      predicate: (result) => result.code === 0 && Str.endsWith("\n200 1")(result.stdout),
      message: "The checkout’s Grafana route did not become ready. Rerun telemetry up or down."
    })
  })
  return { project, proxy, grafana, docker, port, publishRoute, removeRoute }
})

/** Whether a request was answered with a 2xx. A request nobody answers yet (the port not open) is not an error. */
const answers = (request: HttpClientRequest.HttpClientRequest): Effect.Effect<boolean, never, HttpClient.HttpClient> =>
  HttpClient.execute(request).pipe(
    Effect.map((response) => response.status >= 200 && response.status < 300),
    Effect.orElseSucceed(() => false)
  )

const grafanaAnswers = (port: number) => answers(HttpClientRequest.get(`http://127.0.0.1:${port}/api/health`))

const collectorAnswers = (port: number) =>
  answers(
    HttpClientRequest.post(`http://127.0.0.1:${port}/v1/traces`).pipe(
      HttpClientRequest.bodyText('{"resourceSpans":[]}', "application/json")
    )
  )

/** Grafana and the collector both answer: the image starts them inside one container, and both take a little while. */
const ready = Effect.fn("telemetry.ready")(function* (
  at: TelemetryPorts
): Effect.fn.Return<boolean, never, HttpClient.HttpClient> {
  const grafana = yield* grafanaAnswers(at.grafana)
  if (!grafana) return false
  return yield* collectorAnswers(at.otlp)
})

/** Check the current checkout without taking the lifecycle lock or changing the collector binding. */
const stackStatus = Effect.fn("telemetry.status")(function* (): Effect.fn.Return<
  string,
  LifecycleError,
  LifecycleServices | HttpClient.HttpClient
> {
  const { docker, port } = yield* projectTools
  const running = yield* docker(["ps", "--status", "running", "--services", "lgtm"])
  if (Str.trim(running) !== "lgtm") return "Telemetry is not up. This checkout's container is stopped or absent."
  const grafana = yield* port("3000")
  const dashboard = yield* grafanaAnswers(grafana).pipe(Effect.timeoutOption("5 seconds"))
  if (!O.contains(dashboard, true)) return "Telemetry is not up. Grafana failed its health check."
  const otlp = yield* port("4318")
  const collector = yield* collectorAnswers(otlp).pipe(Effect.timeoutOption("5 seconds"))
  return O.contains(collector, true)
    ? "Telemetry is up."
    : "Telemetry is not up. The collector failed its health check."
})

/**
 * The stack started, then asked every 2 s, for up to two minutes, until it answers.
 *
 * @category commands
 */
export const up = Effect.fn("telemetry.up")(function* (): Effect.fn.Return<
  void,
  LifecycleError,
  LifecycleServices | HttpClient.HttpClient
> {
  const { project, proxy, grafana, docker, port, publishRoute, removeRoute } = yield* projectTools
  const binding = yield* telemetryBinding
  yield* proxy.start
  yield* binding.drain()
  yield* removeRoute()
  yield* docker(["up", "-d"])
  const at = yield* Effect.all({ grafana: port("3000"), otlp: port("4318"), grpc: port("4317") }, { concurrency: 1 })
  const answered = yield* ready(at).pipe(
    Effect.repeat({ schedule: Schedule.spaced("2 seconds"), until: (ok) => ok }),
    Effect.timeoutOption("120 seconds")
  )
  if (!O.contains(answered, true)) return yield* CommandFailed.make({ message: noAnswer })
  yield* publishRoute(at.grafana)
  yield* binding.write(at.otlp)
  yield* Console.log(runningText({ grafana, ports: at, project }))
})

/** Release the alias and collector binding before Docker can reuse their ports. */
export const down = Effect.fn("telemetry.down")(function* (): Effect.fn.Return<
  void,
  LifecycleError,
  LifecycleServices
> {
  const { docker, removeRoute } = yield* projectTools
  const binding = yield* telemetryBinding
  yield* binding.drain()
  yield* removeRoute()
  yield* docker(["down", "--volumes"])
  yield* Console.log(stopped)
})

/** Serialize the complete lifecycle, including alias updates and binding publication, within one checkout. */
const locked = Effect.fn("telemetry.locked")(function* (
  verb: "up" | "down"
): Effect.fn.Return<void, LifecycleError | ToolExited, LifecycleServices | HttpClient.HttpClient> {
  const app = yield* App
  const binding = yield* telemetryBinding
  const lock = app.file(".wrangler", "private-telemetry", "lifecycle.lock")
  const held = yield* Config.option(Config.String("INVENTORY_TELEMETRY_LOCK"))
  if (O.contains(held, lock)) return yield* verb === "up" ? up() : down()
  yield* binding.prepare
  const code = yield* app.attach({
    command: "flock",
    args: ["--close", lock, "bun", "cli/src/bin.main.ts", "telemetry", verb],
    env: R.singleton("INVENTORY_TELEMETRY_LOCK", lock)
  })
  if (code !== 0) return yield* ToolExited.make({ tool: "telemetry", code })
})

/**
 * Start, inspect or stop this checkout’s telemetry stack.
 *
 * @category commands
 */
export const telemetryCommand = Command.make("telemetry").pipe(
  Command.withDescription("The optional telemetry stack, in Docker"),
  example({ words: "--help", does: "Lists the telemetry stack's commands" }),
  Command.withSubcommands([
    Command.make("up", {}, () => locked("up")).pipe(
      Command.withDescription("Start the telemetry stack and wait until it answers"),
      example({ does: "Starts the telemetry stack in Docker and waits until it answers" })
    ),
    Command.make("status", {}, () =>
      stackStatus().pipe(
        Effect.catchTag("CommandFailed", (failure) => Effect.succeed(`Telemetry is not up. ${failure.message}`)),
        Effect.flatMap(Console.log)
      )
    ).pipe(
      Command.withDescription("Check this checkout’s Docker container, Grafana and collector without starting them"),
      example({ does: "Reports whether the telemetry stack is up" })
    ),
    Command.make("down", {}, () => locked("down")).pipe(
      Command.withDescription("Stop the telemetry stack and remove it"),
      example({ does: "Stops the telemetry stack and removes it" })
    )
  ])
)

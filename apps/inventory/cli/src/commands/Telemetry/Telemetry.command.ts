/**
 * The optional telemetry stack (telemetry/compose.yaml): Grafana's otel-lgtm image, in Docker.
 * Start and stop the checkout's project and its Grafana alias. Publish a collector binding once ready.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { App } from "../../App.service.ts"
import { CommandFailed, ToolExited } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { localProxy } from "../Dev/LocalProxy.service.ts"
import type { TelemetryPorts } from "./Telemetry.rules.ts"
import { composeArgs, noAnswer, noDocker, runningText, stopped } from "./Telemetry.rules.ts"
import { publishedPort, telemetryBinding } from "./TelemetryBinding.service.ts"

const projectTools = Effect.gen(function* () {
  const app = yield* App
  const proxy = yield* localProxy
  const project = proxy.name("inventory-telemetry")
  const base = composeArgs({ file: app.file("telemetry", "compose.yaml"), project })
  const docker = Effect.fn("telemetry.docker")(function* (words: ReadonlyArray<string>) {
    const result = yield* app
      .capture({ command: "docker", args: [...base, ...words], env: {} })
      .pipe(Effect.mapError(() => CommandFailed.make({ message: noDocker })))
    if (result.code !== 0)
      return yield* CommandFailed.make({ message: `Docker Compose failed for ${project}. ${Str.trim(result.stderr)}` })
    return result.stdout
  })
  const alias = Effect.fn("telemetry.alias")(function* (words: ReadonlyArray<string>, removing: boolean) {
    const result = yield* app.capture({ command: "portless", args: ["alias", ...words], env: proxy.env })
    if (result.code !== 0 && !(removing && Str.includes("No alias found")(result.stderr))) {
      return yield* CommandFailed.make({
        message: `Could not update the checkout’s Grafana route. ${Str.trim(result.stderr)}`
      })
    }
  })
  const port = (internal: string) => docker(["port", "lgtm", internal]).pipe(Effect.flatMap(publishedPort))
  return { project, proxy, docker, alias, port }
})

/** Whether a request was answered with a 2xx. A request nobody answers yet (the port not open) is not an error. */
const answers = (request: HttpClientRequest.HttpClientRequest) =>
  HttpClient.execute(request).pipe(
    Effect.map((response) => response.status >= 200 && response.status < 300),
    Effect.orElseSucceed(() => false)
  )

/** Grafana and the collector both answer: the image starts them inside one container, and both take a little while. */
const ready = Effect.fn("telemetry.ready")(function* (
  at: TelemetryPorts
): Effect.fn.Return<boolean, never, HttpClient.HttpClient> {
  const grafana = yield* answers(HttpClientRequest.get(`http://localhost:${at.grafana}/api/health`))
  if (!grafana) return false
  return yield* answers(
    HttpClientRequest.post(`http://localhost:${at.otlp}/v1/traces`).pipe(
      HttpClientRequest.bodyText('{"resourceSpans":[]}', "application/json")
    )
  )
})

/**
 * The stack started, then asked every 2 s, for up to two minutes, until it answers.
 *
 * @category commands
 */
export const up = Effect.fn("telemetry.up")(function* () {
  const { project, proxy, docker, alias, port } = yield* projectTools
  const binding = yield* telemetryBinding
  yield* proxy.start
  yield* docker(["up", "-d"])
  const at = yield* Effect.all({ grafana: port("3000"), otlp: port("4318"), grpc: port("4317") }, { concurrency: 1 })
  const answered = yield* ready(at).pipe(
    Effect.repeat({ schedule: Schedule.spaced("2 seconds"), until: (ok) => ok }),
    Effect.timeoutOption("120 seconds")
  )
  if (O.isNone(answered)) return yield* CommandFailed.make({ message: noAnswer })
  const name = proxy.name("grafana")
  yield* alias(["--remove", name], true)
  yield* alias([name, String(at.grafana)], false)
  yield* binding.write(at.otlp)
  yield* Console.log(runningText({ grafana: proxy.origin("grafana"), ports: at, project }))
})

/** Release the alias and collector binding before Docker can reuse their ports. */
export const down = Effect.fn("telemetry.down")(function* () {
  const { proxy, docker, alias } = yield* projectTools
  const binding = yield* telemetryBinding
  yield* binding.clear
  yield* alias(["--remove", proxy.name("grafana")], true)
  yield* docker(["down", "--volumes"])
  yield* Console.log(stopped)
})

/** Serialize the complete lifecycle, including alias updates and binding publication, within one checkout. */
const locked = Effect.fn("telemetry.locked")(function* (verb: "up" | "down") {
  const app = yield* App
  const binding = yield* telemetryBinding
  const lock = app.file(".wrangler", "private-telemetry", "lifecycle.lock")
  const held = yield* Config.option(Config.String("INVENTORY_TELEMETRY_LOCK"))
  if (O.contains(held, lock)) return yield* verb === "up" ? up() : down()
  const fs = yield* FileSystem.FileSystem
  yield* fs.makeDirectory(binding.directory, { recursive: true, mode: 0o700 })
  const code = yield* app.attach({
    command: "flock",
    args: ["--close", lock, "bun", "cli/src/bin.main.ts", "telemetry", verb],
    env: { INVENTORY_TELEMETRY_LOCK: lock }
  })
  if (code !== 0) return yield* ToolExited.make({ tool: "telemetry", code })
})

/**
 * `telemetry up` and `telemetry down`.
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
    Command.make("down", {}, () => locked("down")).pipe(
      Command.withDescription("Stop the telemetry stack and remove it"),
      example({ does: "Stops the telemetry stack and removes it" })
    )
  ])
)

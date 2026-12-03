/**
 * The optional telemetry stack (telemetry/compose.yaml): Grafana's otel-lgtm image, in Docker.
 *   bun run beep app telemetry up        start it, wait until it answers, and say how to point the app at it
 *   bun run beep app telemetry down   stop it and remove its container (the data goes with it)
 * Ports: GRAFANA_PORT (3000), OTLP_HTTP_PORT (4318) and OTLP_GRPC_PORT (4317), from the environment.
 * `bun run dev` never starts it, and the app runs the same without it.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Schedule from "effect/Schedule"
import * as Command from "effect/cli/Command"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { App } from "../../App.service.ts"
import { CommandFailed, ToolExited } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import type { TelemetryPorts } from "./Telemetry.rules.ts"
import { composeArgs, noAnswer, noDocker, runningText, stopped } from "./Telemetry.rules.ts"

/** Docker compose on the stack's file, on the terminal's own streams. Docker not there is said in words. */
const compose = Effect.fn("telemetry.compose")(function* (
  words: ReadonlyArray<string>
): Effect.fn.Return<void, CommandFailed | ToolExited, App> {
  const app = yield* App
  const code = yield* app
    .attach({ command: "docker", args: [...composeArgs(app.file("telemetry", "compose.yaml")), ...words], env: {} })
    .pipe(Effect.mapError(() => CommandFailed.make({ message: noDocker })))
  if (code !== 0) return yield* ToolExited.make({ tool: "docker", code })
})

/** The two ports, from the environment. */
const ports = Effect.gen(function* () {
  const grafana = yield* Config.Number("GRAFANA_PORT").pipe(Config.withDefault(3000))
  const otlp = yield* Config.Number("OTLP_HTTP_PORT").pipe(Config.withDefault(4318))
  return { grafana, otlp }
}).pipe(
  Effect.mapError((cause) => CommandFailed.make({ message: `The telemetry ports could not be read: ${cause.message}` }))
)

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
export const up = Effect.fn("telemetry.up")(function* (): Effect.fn.Return<
  void,
  CommandFailed | ToolExited,
  App | HttpClient.HttpClient
> {
  const at = yield* ports
  yield* compose(["up", "-d"])
  const answered = yield* ready(at).pipe(
    Effect.repeat({ schedule: Schedule.spaced("2 seconds"), until: (ok) => ok }),
    Effect.timeoutOption("120 seconds")
  )
  if (O.isNone(answered)) return yield* CommandFailed.make({ message: noAnswer })
  yield* Console.log(runningText(at))
})

/**
 * The stack stopped and its container removed.
 *
 * @category commands
 */
export const down = Effect.fn("telemetry.down")(function* (): Effect.fn.Return<void, CommandFailed | ToolExited, App> {
  yield* compose(["down"])
  yield* Console.log(stopped)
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
    Command.make("up", {}, () => up()).pipe(
      Command.withDescription("Start the telemetry stack and wait until it answers"),
      example({ does: "Starts the telemetry stack in Docker and waits until it answers" })
    ),
    Command.make("down", {}, () => down()).pipe(
      Command.withDescription("Stop the telemetry stack and remove it"),
      example({ does: "Stops the telemetry stack and removes it" })
    )
  ])
)

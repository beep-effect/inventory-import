/**
 * Start the selected local application under its checkout's HTTPS origin.
 *
 * @packageDocumentation
 */

import * as BunSocketServer from "@effect/platform-bun/BunSocketServer"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import type * as HttpClient from "effect/http/HttpClient"
import * as NetAddress from "effect/net/NetAddress"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../../src/internal/identity.ts"
import type { ToolRun } from "../../App.service.ts"
import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed, ToolExited } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { catalogOrigin } from "../Journey/Journey.rules.ts"
import { waitForServer } from "../Journey/Journey.service.ts"
import { foundLocalOrganizations } from "../Seeds/LocalFounding.task.ts"
import { localProxy } from "./LocalProxy.service.ts"

const viteKinds = ["inventory-vite", "taxonomy", "taxonomy-preview"] as const
const stackKinds = ["inventory", "inventory-preview"] as const
const service = Argument.Literals("service", [...stackKinds, ...viteKinds]).pipe(
  Argument.withDescription("The app or local preview to serve")
)
const words = Argument.String("vite-words").pipe(
  Argument.withDescription("Options for Vite on Inventory’s lightweight dev or Taxonomy’s dev and preview"),
  Argument.variadic()
)
const loopback = "127.0.0.1"
const viteOrigin = (said: string) => Str.match(/Local:\s+(http:\/\/127\.0\.0\.1:\d+)\//)(said).pipe(O.flatMap(A.get(1)))
const LoopbackPort = S.FiniteFromString.pipe(
  S.decodeTo(S.Port),
  $I.annotate("LoopbackPort", { description: "The port from a local server's reported address" }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)
const chosenPort = (origin: string) =>
  Str.match(/:(\d+)$/)(origin).pipe(O.flatMap(A.get(1)), O.flatMap(LoopbackPort.decodeOption))
const availablePort = BunSocketServer.make({ host: loopback, port: 0 }).pipe(
  Effect.mapError(() => CommandFailed.make({ message: "Could not allocate an application port on IPv4 loopback." })),
  Effect.flatMap(({ address }) =>
    NetAddress.isInetAddress(address)
      ? Effect.succeed(address.port)
      : CommandFailed.make({ message: "Could not read the allocated application port." })
  ),
  Effect.scoped
)

type Service = (typeof viteKinds)[number] | (typeof stackKinds)[number]
type LocalError = CommandFailed | ToolExited | ToolUnstarted | Config.ConfigError | PlatformError.PlatformError
type Needs = App | FileSystem.FileSystem | HttpClient.HttpClient | Scope.Scope
type StartInput = { readonly service: Service; readonly words: ReadonlyArray<string>; readonly publicUrl: string }
type RouteInput = StartInput & { readonly proxy: Effect.Success<typeof localProxy>; readonly lock: string }

const listeningPort = Effect.fn("Local.listeningPort")(function* (
  service: Service
): Effect.fn.Return<number, CommandFailed | Config.ConfigError> {
  const pinned = yield* Config.option(Config.Port("PORTLESS_APP_PORT"))
  if (O.contains(pinned, 0))
    return yield* CommandFailed.make({ message: "PORTLESS_APP_PORT must be between 1 and 65535." })
  if (O.isSome(pinned)) return pinned.value
  return yield* A.contains(stackKinds, service) ? availablePort : Effect.succeed(0)
})

const stackTool = ({
  service,
  words,
  env,
  port
}: {
  readonly service: (typeof stackKinds)[number]
  readonly words: ReadonlyArray<string>
  readonly env: ToolRun["env"]
  readonly port: number
}) => {
  if (A.isReadonlyArrayNonEmpty(words))
    return Effect.fail(
      CommandFailed.make({ message: "Set PORTLESS_APP_PORT to choose the Inventory stack’s upstream port." })
    )
  const args = service === "inventory" ? ["dev", "stack"] : ["build", "preview"]
  return Effect.succeed({ command: "bun", args: ["cli/src/bin.main.ts", ...args], env, port })
}

const launch = Effect.fn("Local.launch")(function* ({
  service,
  words,
  publicUrl
}: StartInput): Effect.fn.Return<ToolRun & { readonly port: number }, CommandFailed | Config.ConfigError, App> {
  const app = yield* App
  const port = yield* listeningPort(service)
  const env = {
    PORT: String(port),
    HOST: loopback,
    PORTLESS_URL: publicUrl,
    __VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS: ".localhost",
    FORCE_COLOR: "0",
    NO_COLOR: "1"
  }
  if (service === "inventory" || service === "inventory-preview") return yield* stackTool({ service, words, env, port })
  const portFlag = A.some(words, (word) => /^(?:--port|-p)(?:=|$)/.test(word))
  if (portFlag && port !== 0)
    return yield* CommandFailed.make({ message: "Give Vite --port or set PORTLESS_APP_PORT for the upstream port." })
  const command = yield* app.installed(".bin/vite")
  const taxonomy = app.file("..", "taxonomy")
  const entry = { "inventory-vite": [], taxonomy: [taxonomy], "taxonomy-preview": ["preview", taxonomy] }[service]
  const portWords = portFlag ? [] : ["--port", String(port)]
  return { command, args: [...entry, ...words, "--host", loopback, "--strictPort", ...portWords], env, port }
})

const holdRoute = Effect.fn("Local.holdRoute")(function* (
  input: RouteInput
): Effect.fn.Return<void, LocalError, Needs> {
  const app = yield* App
  const tool = yield* launch(input)
  if (A.some(tool.args, (word) => A.contains(["--help", "-h", "--version", "-v"], word))) {
    const code = yield* app.attach(tool)
    if (code !== 0) return yield* ToolExited.make({ tool: "vite", code })
    return
  }
  const child = yield* app.running(tool)
  const said = child.said.pipe(
    Stream.tap((piece) =>
      app.writeErr(piece).pipe(Effect.ignore({ log: "Warn", message: "The local app's output could not be written" }))
    )
  )
  const upstream = yield* waitForServer({
    server: { ...child, said },
    port: tool.port,
    originFrom: input.service === "inventory" ? catalogOrigin : viteOrigin
  }).pipe(
    Effect.map(chosenPort),
    Effect.catchTags({
      ServerStopped: (error) =>
        CommandFailed.make({
          message: `The local app exited with code ${error.code} before reporting a listener. ${error.said}`
        }),
      ServerLate: () =>
        CommandFailed.make({
          message: "The local app did not report a listener within three minutes. Review its output above."
        })
    })
  )
  if (O.isNone(upstream)) return yield* CommandFailed.make({ message: "The local app did not report a listener port." })
  yield* input.proxy.lease({ service: input.service, upstream: upstream.value })
  yield* Console.log(`Local app: ${input.publicUrl}`)
  // The founding runs beside the app: the site answers meanwhile, and closing the app stops it.
  if (A.contains(stackKinds, input.service)) yield* foundLocalOrganizations(input.publicUrl).pipe(Effect.forkScoped)
  const code = yield* child.exited
  if (code !== 0) return yield* ToolExited.make({ tool: "local app", code })
})

const underLock = Effect.fn("Local.underLock")(function* (input: RouteInput): Effect.fn.Return<void, LocalError, App> {
  const app = yield* App
  yield* input.proxy.start
  const code = yield* app.attach({
    command: "flock",
    args: [
      "--close",
      "--nonblock",
      "--conflict-exit-code",
      "75",
      input.lock,
      "bun",
      "cli/src/bin.main.ts",
      "dev",
      "local",
      input.service,
      "--",
      ...input.words
    ],
    env: R.singleton("INVENTORY_LOCAL_LOCK", input.lock)
  })
  if (code === 75) return yield* CommandFailed.make({ message: `A process is already starting ${input.publicUrl}.` })
  if (code !== 0) return yield* ToolExited.make({ tool: "local app", code })
})

const local = Effect.fn("Local.run")(function* ({
  service,
  words
}: {
  readonly service: Service
  readonly words: ReadonlyArray<string>
}): Effect.fn.Return<void, LocalError, Needs | Path.Path> {
  const proxy = yield* localProxy
  const lock = proxy.lock(service)
  const held = yield* Config.option(Config.String("INVENTORY_LOCAL_LOCK"))
  const input = { service, words, proxy, lock, publicUrl: proxy.origin(service) }
  yield* proxy.free(service)
  return yield* O.contains(held, lock) ? holdRoute(input) : underLock(input)
}, Effect.scoped)

/**
 * Serve a checkout-owned route once the child reports its listener.
 *
 * @category commands
 */
export const localCommand = Command.make("local", { service, words }, local).pipe(
  Command.withDescription("Serve a local app at its checkout’s named HTTPS origin"),
  example({ words: "inventory", does: "Starts Inventory's Alchemy stack behind Portless" })
)

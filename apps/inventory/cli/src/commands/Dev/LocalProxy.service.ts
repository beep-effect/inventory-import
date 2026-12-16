/**
 * Portless routes for one checkout, on the repository's shared unprivileged HTTPS listener.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Hash from "effect/Hash"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Str from "effect/String"

import { RouteStore } from "portless"

import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed } from "../../Cli.errors.ts"

/** The checkout label and a path fingerprint together distinguish equally named or detached worktrees. */
export const localProxy = Effect.gen(function* () {
  const app = yield* App
  const path = yield* Path.Path
  const fs = yield* FileSystem.FileSystem
  const root = yield* fs.realPath(path.resolve(app.dir, "../.."))
  const label = pipe(
    path.basename(root),
    Str.toLowerCase,
    Str.replace(/[^a-z0-9]+/g, "-"),
    Str.slice(0, 29),
    Str.replace(/^-|-$/g, "")
  )
  const checkout = `${label || "checkout"}-${(Hash.string(root) >>> 0).toString(36)}`
  const home = yield* Config.String("HOME")
  const state = path.join(home, ".local", "state", "inventory-portless")
  const port = yield* Config.Port("INVENTORY_PROXY_PORT").pipe(Config.withDefault(2443))
  if (port < 1024) return yield* CommandFailed.make({ message: "INVENTORY_PROXY_PORT must be between 1024 and 65535." })
  const env = {
    PORTLESS_STATE_DIR: state,
    PORTLESS_PORT: String(port),
    PORTLESS_HTTPS: "1",
    PORTLESS_LAN: "0",
    PORTLESS_TLD: "localhost",
    PORTLESS_SYNC_HOSTS: "0",
    PORTLESS_NGROK: "0",
    PORTLESS_FUNNEL: "0",
    PORTLESS_TAILSCALE: "0"
  }
  const name = (service: string) => `${service}-${checkout}`
  const hostname = (service: string) => `${name(service)}.localhost`
  const origin = (service: string) => `https://${hostname(service)}:${port}`
  const start = Effect.gen(function* () {
    yield* fs.makeDirectory(state, { recursive: true, mode: 0o700 })
    const cli = yield* app.installed(".bin/portless")
    const tool = yield* app.capture({
      command: "flock",
      args: [
        "--close",
        path.join(state, "startup.lock"),
        cli,
        "proxy",
        "start",
        "--port",
        String(port),
        "--https",
        "--skip-trust"
      ],
      env
    })
    if (tool.code !== 0)
      return yield* CommandFailed.make({
        message: `Could not start the local HTTPS proxy on ${port}. ${Str.trim(tool.stderr)}`
      })
    const recorded = yield* fs.readFileString(path.join(state, "proxy.port")).pipe(Effect.orElseSucceed(() => ""))
    if (Str.trim(recorded) !== String(port))
      return yield* CommandFailed.make({
        message: `Port ${port} is occupied or the proxy state belongs to another listener. Check the listener before starting the app.`
      })
    yield* checkProxy(["--cacert", path.join(state, "ca.pem"), "--capath", state]).pipe(
      Effect.mapError(() =>
        CommandFailed.make({
          message: `Port ${port} does not answer with this repository’s Portless certificate and proxy marker.`
        })
      )
    )
    yield* checkProxy([]).pipe(
      Effect.mapError(() =>
        CommandFailed.make({ message: "Trust the local HTTPS certificate using docs/local-development.md." })
      )
    )
  })
  const checkProxy = Effect.fn("LocalProxy.checkProxy")(function* (
    trust: ReadonlyArray<string>
  ): Effect.fn.Return<void, CommandFailed | ToolUnstarted> {
    const answer = yield* app.capture({
      command: "curl",
      args: [
        "--disable",
        "--silent",
        "--show-error",
        "--noproxy",
        "*",
        "--ipv4",
        "--max-time",
        "5",
        "--output",
        "/dev/null",
        "--write-out",
        "%header{x-portless}",
        ...trust,
        origin("probe")
      ],
      env: {}
    })
    if (answer.code !== 0 || Str.trim(answer.stdout) !== "1")
      return yield* CommandFailed.make({ message: "The Portless HTTPS probe did not answer." })
  })
  const routes = new RouteStore(state)
  const route = (service: string) => A.findFirst(routes.loadRoutes(), (route) => route.hostname === hostname(service))
  const free = (service: string): Effect.Effect<void, CommandFailed> =>
    Effect.suspend(() =>
      O.isNone(route(service))
        ? Effect.void
        : CommandFailed.make({ message: `A process already owns ${origin(service)}.` })
    )
  const lease = ({ service, upstream }: { readonly service: string; readonly upstream: number }) =>
    Effect.acquireRelease(
      free(service).pipe(
        Effect.andThen(
          Effect.tryPromise({
            try: () => routes.register({ hostnames: [hostname(service)], port: upstream, pid: process.pid }),
            catch: () => CommandFailed.make({ message: `Could not register ${origin(service)} with Portless.` })
          }).pipe(Effect.asVoid)
        )
      ),
      () =>
        Effect.try({
          try: () => routes.remove([hostname(service)], process.pid),
          catch: () => CommandFailed.make({ message: `Could not release ${origin(service)} from Portless.` })
        }).pipe(Effect.ignore({ log: "Warn", message: "The owned Portless route could not be released" }))
    )
  const lock = (service: string) => path.join(state, `${name(service)}.lock`)
  return { checkout, env, name, origin, start, free, lease, lock }
})

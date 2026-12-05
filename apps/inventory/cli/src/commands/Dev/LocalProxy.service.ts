/**
 * Portless routes for one checkout. A dedicated unprivileged HTTPS listener shares routes among
 * this repository's checkouts without changing the workstation's default Portless proxy.
 *
 * @packageDocumentation
 */
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Hash from "effect/Hash"
import * as Path from "effect/Path"
import * as Str from "effect/String"

import { App } from "../../App.service.ts"
import { CommandFailed, ToolExited } from "../../Cli.errors.ts"

/** The checkout label and a path fingerprint together distinguish equally named or detached worktrees. */
export const localProxy = Effect.gen(function* () {
  const app = yield* App
  const path = yield* Path.Path
  const root = path.resolve(app.dir, "../..")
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
  const port = yield* Config.Int("INVENTORY_PROXY_PORT").pipe(Config.withDefault(2443))
  if (port < 1024 || port > 65535)
    return yield* CommandFailed.make({ message: "INVENTORY_PROXY_PORT must be between 1024 and 65535." })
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
  const origin = (service: string) => `https://${name(service)}.localhost:${port}`
  const start = Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    yield* fs.makeDirectory(state, { recursive: true, mode: 0o700 })
    const tool = yield* app.capture({
      command: "flock",
      args: [
        "--close",
        path.join(state, "startup.lock"),
        "portless",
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
    const trusted = yield* app.capture({
      command: "curl",
      args: [
        "--silent",
        "--show-error",
        "--noproxy",
        "*",
        "--max-time",
        "5",
        "--output",
        "/dev/null",
        "--write-out",
        "%header{x-portless}",
        origin("probe")
      ],
      env: {}
    })
    if (trusted.code !== 0 || Str.trim(trusted.stdout) !== "1")
      return yield* CommandFailed.make({
        message: `The HTTPS proxy failed certificate or connection verification. See docs/local-development.md. ${Str.trim(trusted.stderr)}`
      })
  })
  const run = Effect.fn("localProxy.run")(function* (
    service: string,
    args: ReadonlyArray<string>,
    extra: Readonly<Record<string, string>> = {}
  ) {
    yield* start
    const code = yield* app.attach({ command: "portless", args: [name(service), ...args], env: { ...env, ...extra } })
    if (code !== 0) return yield* ToolExited.make({ tool: "portless", code })
  })
  return { checkout, env, name, origin, start, run }
})

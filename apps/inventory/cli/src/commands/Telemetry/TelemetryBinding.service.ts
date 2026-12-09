/**
 * The collector that the current checkout's app exports to. Compose publishes an ephemeral
 * loopback port. Only a validated port number crosses from this receipt into a Worker binding.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../../src/internal/identity.ts"
import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed } from "../../Cli.errors.ts"

const PublishedPort = S.String.pipe(
  S.check(S.isPattern(/^[1-9][0-9]{0,4}$/)),
  S.decodeTo(S.FiniteFromString),
  S.decodeTo(S.Port),
  $I.annotate("PublishedPort", { description: "The positive decimal port published by the local telemetry project" }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/** A managed worker exited before startup because the collector receipt changed. */
export const bindingChangedExit = 75

/** Read or atomically replace the checkout's private collector port. */
export const telemetryBinding = Effect.gen(function* () {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const directory = app.file(".wrangler", "private-telemetry")
  const file = app.file(".wrangler", "private-telemetry", "http-port")
  const lease = app.file(".wrangler", "private-telemetry", "exporter.lock")
  const prepare = fs.makeDirectory(directory, { recursive: true, mode: 0o700 })
  const read = fs.readFileString(file).pipe(
    Effect.map(PublishedPort.decodeOption),
    Effect.catchIf(
      (error) => error.reason._tag === "NotFound",
      () => Effect.succeedNone
    )
  )
  const drain = Effect.fn("telemetry.binding.drain")(function* (): Effect.fn.Return<
    void,
    PlatformError.PlatformError | ToolUnstarted | CommandFailed
  > {
    yield* prepare
    yield* fs.remove(file, { force: true })
    // A generation checks the receipt under its shared lease before serving and holds the lease until exit.
    const result = yield* app.capture({
      command: "flock",
      args: ["--exclusive", "--timeout", "30", lease, "true"],
      env: {}
    })
    if (result.code !== 0) {
      return yield* CommandFailed.make({
        message: `The Inventory Workers did not release this checkout’s collector. Docker was left running. ${Str.trim(result.stderr)}`
      })
    }
  })
  const write = Effect.fn("telemetry.binding.write")(function* (
    port: number
  ): Effect.fn.Return<void, PlatformError.PlatformError, Scope.Scope> {
    yield* prepare
    const temp = yield* fs.makeTempFileScoped({ directory })
    yield* fs.writeFileString(temp, String(port))
    yield* fs.rename(temp, file)
  }, Effect.scoped)
  const withLease = ({
    port,
    project,
    command,
    args
  }: {
    readonly port: number
    readonly project: string
    readonly command: string
    readonly args: ReadonlyArray<string>
  }) => ({
    command: "flock",
    args: [
      "--shared",
      "--no-fork",
      lease,
      "sh",
      "-c",
      // Keep the lock descriptor across exec. Verify the owning service before passing its port to Alchemy.
      `current=$(cat -- "$1" 2>/dev/null) && [ "$current" = "$2" ] || exit "$3"
        running=$(docker compose -p "$4" -f "$5" ps --status running -q lgtm 2>/dev/null)
        published=$(docker compose -p "$4" -f "$5" port lgtm 4318 2>/dev/null)
        if [ -z "$running" ] || [ "$published" != "127.0.0.1:$2" ]; then
          export INVENTORY_MANAGED_OTLP_PORT=0
          printf '%s\n' 'This checkout’s recorded collector is unavailable. Run telemetry up to restore it.' >&2
        fi
        shift 5
        exec "$@"`,
      "inventory-collector-lease",
      file,
      String(port),
      String(bindingChangedExit),
      project,
      app.file("telemetry", "compose.yaml"),
      command,
      ...args
    ]
  })
  return { prepare, read, drain, write, withLease }
})

/** Compose must publish the requested TCP port on this host's IPv4 loopback. */
export const publishedPort = (published: string): Effect.Effect<number, CommandFailed> => {
  const host = "127.0.0.1:"
  const address = Str.trim(published)
  const port = PublishedPort.decodeOption(Str.slice(host.length)(address))
  return Str.startsWith(host)(address) && O.isSome(port)
    ? Effect.succeed(port.value)
    : Effect.fail(CommandFailed.make({ message: "Docker did not report one published IPv4 loopback port." }))
}

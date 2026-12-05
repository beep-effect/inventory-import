/**
 * The collector that the current checkout's app exports to. Compose publishes an ephemeral
 * loopback port. Only a validated port number crosses from this receipt into a Worker binding.
 *
 * @packageDocumentation
 */
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"

/** Read or atomically replace the checkout's private collector port. */
export const telemetryBinding = Effect.gen(function* () {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const directory = app.file(".wrangler", "private-telemetry")
  const file = app.file(".wrangler", "private-telemetry", "http-port")
  const read = fs.readFileString(file).pipe(
    Effect.map((text) => S.decodeOption(S.FiniteFromString.pipe(S.decodeTo(S.Port)))(Str.trim(text))),
    Effect.catchIf(
      (error) => error.reason._tag === "NotFound",
      () => Effect.succeedNone
    )
  )
  const clear = fs.remove(file, { force: true })
  const write = Effect.fn("telemetry.binding.write")(function* (port: number) {
    yield* fs.makeDirectory(directory, { recursive: true, mode: 0o700 })
    const temp = yield* fs.makeTempFileScoped({ directory })
    yield* fs.writeFileString(temp, String(port))
    yield* fs.rename(temp, file)
  }, Effect.scoped)
  return { directory, read, clear, write }
})

/** Compose must publish the requested TCP port on this host's IPv4 loopback. */
export const publishedPort = (published: string) => {
  const host = "127.0.0.1:"
  const address = Str.trim(published)
  const port = S.decodeOption(S.FiniteFromString.pipe(S.decodeTo(S.Port)))(Str.slice(host.length)(address))
  return Str.startsWith(host)(address) && O.isSome(port) && port.value > 0
    ? Effect.succeed(port.value)
    : Effect.fail(CommandFailed.make({ message: "Docker did not report one published IPv4 loopback port." }))
}

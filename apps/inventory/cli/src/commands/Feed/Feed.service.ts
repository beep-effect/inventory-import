/**
 * This checkout's own Compose project of the inventory feed, and the private folder with its secrets. No secret is
 * printed or passed as an argument.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { ComparisonFeedSettings } from "../../../../src/server/ComparisonFeed.config.ts"
import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { localProxy } from "../Dev/LocalProxy.service.ts"
import { composeArgs } from "../Telemetry/Telemetry.rules.ts"
import { publishedPort } from "../Telemetry/TelemetryBinding.service.ts"
import { composeEnv, databaseUrl, withoutSecrets } from "./Feed.rules.ts"
import { FeedSecrets } from "./Feed.schema.ts"

/**
 * The project's name, its private files and its Compose commands.
 *
 * @category programs
 */
export const feedProject = Effect.gen(function* () {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const proxy = yield* localProxy
  const project = proxy.name("inventory-feed")
  const directory = app.file(".wrangler", "private-feed")
  const secretsFile = app.file(".wrangler", "private-feed", "secrets.json")
  const settingsFile = app.file(".wrangler", "private-feed", "worker.json")
  const base = composeArgs({ file: app.file("feed", "compose.yaml"), project })

  const prepare = fs
    .makeDirectory(directory, { recursive: true, mode: 0o700 })
    .pipe(CommandFailed.mapMakeDirectoryError(directory))
  const write = Effect.fn("feed.write")(function* ({
    file,
    text
  }: {
    readonly file: string
    readonly text: string
  }): Effect.fn.Return<void, CommandFailed> {
    yield* prepare
    yield* fs.makeTempFileScoped({ directory }).pipe(
      Effect.tap((temp) => fs.chmod(temp, 0o600)),
      Effect.tap((temp) => fs.writeFileString(temp, text)),
      Effect.flatMap((temp) => fs.rename(temp, file)),
      Effect.scoped,
      CommandFailed.mapWriteError(file)
    )
  })
  /** The checkout's secrets, or none before its first start. */
  const secrets = Effect.gen(function* () {
    const there = yield* app.exists(secretsFile)
    if (!there) return O.none<FeedSecrets>()
    const text = yield* fs.readFileString(secretsFile).pipe(CommandFailed.mapReadError(secretsFile))
    // The decode error could quote the file.
    return yield* FeedSecrets.decodeJson(text).pipe(
      Effect.asSome,
      Effect.mapError(() =>
        CommandFailed.make({
          message: "This checkout's feed secrets cannot be read. Run bun run beep app feed down, then feed up."
        })
      )
    )
  })
  const mint = Effect.gen(function* () {
    const made = FeedSecrets.mint()
    const text = yield* FeedSecrets.encodeJson(made).pipe(CommandFailed.mapWriteError(secretsFile))
    yield* write({ file: secretsFile, text })
    return made
  })
  const remove = fs
    .remove(secretsFile, { force: true })
    .pipe(Effect.andThen(fs.remove(settingsFile, { force: true })), CommandFailed.mapRemoveError(directory))

  const compose = Effect.fn("feed.compose")(function* ({
    known,
    words,
    electric = O.none()
  }: {
    readonly known: FeedSecrets
    readonly words: ReadonlyArray<string>
    /** The port Electric is published on. Docker chooses one unless it is given. */
    readonly electric?: O.Option<number>
  }): Effect.fn.Return<string, CommandFailed | ToolUnstarted> {
    const env = { ...composeEnv(known), ...R.getSomes({ FEED_ELECTRIC_PORT: O.map(electric, String) }) }
    const answer = yield* app.capture({ command: "docker", args: [...base, ...words], env })
    if (answer.code === 0) return answer.stdout
    return yield* CommandFailed.make({
      message: `Docker Compose failed for ${project}. ${withoutSecrets({ said: answer.stderr, secrets: known })}`
    })
  })
  const port = ({ known, of }: { readonly known: FeedSecrets; readonly of: "postgres" | "electric" }) =>
    compose({ known, words: ["port", of, of === "postgres" ? "5432" : "3000"] }).pipe(Effect.flatMap(publishedPort))

  /** What the site's Worker is given as `INVENTORY_FEED`. */
  const publishSettings = Effect.fn("feed.publishSettings")(function* ({
    known,
    postgres,
    electric
  }: {
    readonly known: FeedSecrets
    readonly postgres: number
    readonly electric: number
  }): Effect.fn.Return<void, CommandFailed> {
    const settings = ComparisonFeedSettings.make({
      electric: new URL(`http://127.0.0.1:${electric}`),
      electricSecret: known.electricSecret,
      reader: databaseUrl({ role: "inventory_reader", password: known.reader, port: postgres }),
      relaySecret: known.relaySecret
    })
    const text = yield* ComparisonFeedSettings.encodeJson(settings).pipe(CommandFailed.mapWriteError(settingsFile))
    yield* write({ file: settingsFile, text })
  })
  /** The settings' text as the site is given it, or none before `feed up`. */
  const settings = Effect.gen(function* () {
    const there = yield* app.exists(settingsFile)
    if (!there) return O.none<string>()
    return yield* fs.readFileString(settingsFile).pipe(CommandFailed.mapReadError(settingsFile), Effect.asSome)
  })
  return { project, prepare, secrets, mint, remove, compose, port, publishSettings, settings }
})

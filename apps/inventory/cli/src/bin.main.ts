#!/usr/bin/env bun
/**
 * The entry of the app's CLI: `bun cli/src/bin.main.ts <group> <command>` from `apps/inventory`, which the app's
 * `package.json` lines run by their names (`bun run db:migrate`, `bun run dev:https`).
 *
 * A command that could not do its work prints its one sentence and exits with 1. A tool it ran that ended badly has
 * said why itself, and its exit code becomes the CLI's. Anything else is a defect and is printed whole.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Stdio from "effect/Stdio"
import * as Command from "effect/cli/Command"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { Invariant } from "@inventory/kernel/Invariant"

import { App } from "./App.service.ts"
import { passedThrough } from "./Cli.rules.ts"
import { rootCommand } from "./Root.command.ts"
import { Journey } from "./commands/Journey/Journey.service.ts"

/** What every command runs with: the app, a journey's ground, Bun's services, secure randomness and an HTTP client. */
const services = Layer.mergeAll(
  Journey.layer.pipe(Layer.provideMerge(App.layer)),
  SecureRandom.layerWebCrypto,
  FetchHttpClient.layer
).pipe(Layer.provideMerge(BunServices.layer))

/** The part of the app's `package.json` the CLI reads: the version `--version` prints. */
const Manifest = S.fromJsonString(
  S.Struct({ version: S.String.pipe(S.annotateKey({ description: "The app's version" })) })
).pipe(withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) })))

/** The app's version, from its `package.json`. */
const version = Effect.gen(function* () {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  // The app's own manifest, beside the CLI in every copy of it: a good install rules out its absence.
  const text = yield* fs
    .readFileString(app.file("package.json"))
    .pipe(
      Effect.catchTag("PlatformError", () =>
        Effect.die(Invariant.make({ message: "The app's own package.json could not be read" }))
      )
    )
  const manifest = yield* Manifest.decodeEffect(text).pipe(
    Effect.catchTag("SchemaError", () =>
      Effect.die(Invariant.make({ message: "The app's own package.json has no version" }))
    )
  )
  return manifest.version
})

/** The command line run with the app's version: the arguments, passed through, and the command they name. */
const run = Effect.gen(function* () {
  const args = yield* Stdio.Stdio.use((stdio) => stdio.args)
  return yield* Command.runWith(rootCommand, { version: yield* version })(passedThrough(args))
})

// The entry point: the services are built once, for the run, and the command is given what they made.
Layer.build(services).pipe(
  Effect.flatMap((context) => Effect.provideContext(run, context)),
  Effect.scoped,
  Effect.tapErrorTag("CommandFailed", (error) => Console.error(error.message)),
  Effect.tapErrorTag("ToolUnstarted", (error) =>
    Console.error(diagnosticPath({ text: `${error.tool} could not be started: ${error.reason}`, file: error.tool }))
  ),
  Effect.tapDefect((defect) => Console.error(Cause.die(defect).pipe(Cause.pretty))),
  BunRuntime.runMain({ disableErrorReporting: true })
)

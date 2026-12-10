/**
 * Profiles the built Website Worker locally and records the result in the CI summary.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import type { ToolAnswer } from "../../App.service.ts"
import { App } from "../../App.service.ts"
import { example } from "../../Door.data.ts"
import { workersFolder } from "./Identity.command.ts"

const activeTime = /\bActive:\s+(\d+(?:\.\d+)?) ms\b/

/** What the Wrangler profile needs from the Cloudflare plugin's worker.config.json. */
const BuiltWorker = S.fromJsonString(
  S.Struct({ name: S.String, compatibilityDate: S.String, compatibilityFlags: S.Array(S.String).pipe(S.optional) })
)
  .annotate({ description: "The Worker the Cloudflare Vite plugin built, as its worker.config.json states it" })
  .pipe(withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) })))

/** The Worker the Cloudflare Vite plugin built, as its worker.config.json states it. */
type BuiltWorker = typeof BuiltWorker.Type

/** The Website's build: its folder in the plugin's build output, its code under `bundle/`. */
const website = `${workersFolder}/default`

/**
 * A Wrangler configuration for the built bundle, as it is: Wrangler loads it without bundling again, and finds the
 * chunks beside the entry.
 */
const ProfiledConfig = S.fromJsonString(
  S.Struct({
    name: S.String,
    main: S.String,
    compatibility_date: S.String,
    compatibility_flags: S.Array(S.String),
    no_bundle: S.Boolean,
    find_additional_modules: S.Boolean,
    base_dir: S.String,
    rules: S.Array(S.Struct({ type: S.String, globs: S.Array(S.String) }))
  })
)
  .annotate({ description: "The Wrangler configuration the startup profile runs the built bundle with" })
  .pipe(withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) })))

const profiled = (input: { readonly worker: BuiltWorker; readonly bundle: string }) =>
  ProfiledConfig.encodeEffect({
    name: input.worker.name,
    main: `${input.bundle}/index.js`,
    compatibility_date: input.worker.compatibilityDate,
    compatibility_flags: input.worker.compatibilityFlags ?? [],
    no_bundle: true,
    find_additional_modules: true,
    base_dir: input.bundle,
    rules: [{ type: "ESModule", globs: ["**/*.js"] }]
  })

/** The summary line for one Wrangler run: its active CPU time, or why there is none. */
const startupLine = (result: O.Option<ToolAnswer>): string => {
  if (O.isNone(result)) return "Unavailable. Wrangler could not run."
  if (result.value.code !== 0) return `Unavailable. Wrangler exited with code ${result.value.code}.`
  const match = activeTime.exec(result.value.stdout)
  return match?.[1] === undefined
    ? "Unavailable. Wrangler did not report active CPU time."
    : `Active CPU time: **${match[1]} ms** (local Wrangler profile).`
}

const profile = Effect.fn("build.startup")(function* (): Effect.fn.Return<
  string,
  never,
  App | FileSystem.FileSystem | Scope.Scope
> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const built = app.file(website, "worker.config.json")
  if (!(yield* app.exists(built))) {
    return "Unavailable. The Website build is missing."
  }
  const worker = yield* fs.readFileString(built).pipe(Effect.flatMap(BuiltWorker.decodeUnknownEffect), Effect.option)
  if (O.isNone(worker)) return "Unavailable. The Website build's worker.config.json could not be read."
  const config = yield* fs.makeTempFileScoped({ suffix: ".json" }).pipe(
    Effect.tap((path) =>
      profiled({ worker: worker.value, bundle: app.file(website, "bundle") }).pipe(
        Effect.flatMap((text) => fs.writeFileString(path, text))
      )
    ),
    Effect.option
  )
  if (O.isNone(config)) return "Unavailable. Wrangler's configuration for the build could not be written."

  const wrangler = yield* app.installed(".bin/wrangler").pipe(Effect.option)
  if (O.isNone(wrangler)) return "Unavailable. Wrangler is missing."

  const profileFile = yield* fs.makeTempFileScoped({ suffix: ".cpuprofile" }).pipe(Effect.option)
  if (O.isNone(profileFile)) return "Unavailable. Wrangler's temporary profile file could not be created."

  const result = yield* app
    .capture({
      command: wrangler.value,
      args: [
        "check",
        "startup",
        "--config",
        config.value,
        // The deploy Wrangler runs inside the profile reads its configuration on its own, so it is given the same one.
        `--args=--no-bundle --config ${config.value}`,
        "--outfile",
        profileFile.value
      ],
      env: { NO_COLOR: "1", WRANGLER_SEND_METRICS: "false" }
    })
    .pipe(Effect.option)
  return startupLine(result)
})

const record = Effect.fn("build.startup.record")(function* (): Effect.fn.Return<
  void,
  never,
  App | FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const result = yield* profile().pipe(
    Effect.scoped,
    Effect.timeoutOrElse({
      duration: "60 seconds",
      orElse: () => Effect.succeed("Unavailable. The profile timed out.")
    }),
    Effect.catchCause(() => Effect.succeed("Unavailable. The profiler stopped unexpectedly."))
  )
  const summary = `\n### Website Worker startup\n\n${result}\n`
  yield* Console.log(summary)
  const destination = yield* Config.option(Config.String("GITHUB_STEP_SUMMARY")).pipe(Effect.orElseSucceed(O.none))
  if (O.isSome(destination)) {
    yield* fs
      .writeFileString(destination.value, summary, { flag: "a" })
      .pipe(
        Effect.ignore({ log: "Warn", message: "The Website startup result could not be appended to the job summary" })
      )
  }
})

/**
 * Report Website startup CPU from the production bundle.
 *
 * @category programs
 */
export const startupCommand = Command.make("startup", {}, record).pipe(
  Command.withDescription(
    "Profile the built Website Worker with Wrangler and record active CPU time in the job summary when run in CI"
  ),
  example({ does: "Reports startup CPU after the Website build" })
)

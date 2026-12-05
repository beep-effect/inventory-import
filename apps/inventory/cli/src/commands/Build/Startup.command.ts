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
import type * as Scope from "effect/Scope"
import * as Command from "effect/cli/Command"

import { App } from "../../App.service.ts"
import { example } from "../../Door.data.ts"

const activeTime = /\bActive:\s+(\d+(?:\.\d+)?) ms\b/

const profile = Effect.fn("build.startup")(function* (): Effect.fn.Return<
  string,
  never,
  App | FileSystem.FileSystem | Scope.Scope
> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  if (!(yield* app.exists(app.file("dist", "inventory", "wrangler.json")))) {
    return "Unavailable. The Website build is missing."
  }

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
        "dist/inventory/wrangler.json",
        "--args=--no-bundle",
        "--outfile",
        profileFile.value
      ],
      env: { NO_COLOR: "1", WRANGLER_SEND_METRICS: "false" }
    })
    .pipe(Effect.option)

  if (O.isNone(result)) return "Unavailable. Wrangler could not run."
  if (result.value.code !== 0) return `Unavailable. Wrangler exited with code ${result.value.code}.`

  const match = activeTime.exec(result.value.stdout)
  return match?.[1] === undefined
    ? "Unavailable. Wrangler did not report active CPU time."
    : `Active CPU time: **${match[1]} ms** (local Wrangler profile).`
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

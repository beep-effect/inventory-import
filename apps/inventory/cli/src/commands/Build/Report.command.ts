/**
 * `build report`: what each chunk of the browser's build is made of, read from the visualizer's data
 * (.scratch/bundle/client.json; the treemap is .scratch/bundle/client.html, both written by `BUNDLE_REPORT=1 vite
 * build`). One line per chunk, largest first, so a byte is moved to the route that needs it on evidence, not on a
 * guess.
 *
 *   bun run build:report               every chunk over 2 kB
 *   bun run build:report -- index      only the chunks whose name contains "index"
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"

import { App } from "../../App.service.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { bundleFolder, reportLines } from "./BundleReport.rules.ts"

/**
 * The report printed, for the chunks whose name holds `filter` ("" for every chunk).
 *
 * @category commands
 */
export const report = Effect.fn("build.report")(function* (input: {
  readonly filter: string
}): Effect.fn.Return<void, CommandFailed, App | FileSystem.FileSystem> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const file = app.file(bundleFolder, "client.json")
  const text = yield* fs.readFileString(file).pipe(
    Effect.mapError((cause) =>
      CommandFailed.make({
        file: file,
        message: `${file} could not be read: ${cause.message}. \`bun run build:report\` writes it with the build.`
      })
    )
  )
  const lines = yield* reportLines({ text, filter: input.filter })
  yield* Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true })
})

const filter = Argument.String("filter").pipe(
  Argument.withDescription("Only the chunks whose name contains this text"),
  Argument.withDefault("")
)

/**
 * `build report [filter]`.
 *
 * @category commands
 */
export const reportCommand = Command.make("report", { filter }, (input) => report(input)).pipe(
  Command.withDescription("Say what each chunk of the browser's build is made of, largest first"),
  examples([
    { does: "Says what each chunk of the browser's build is made of, largest first" },
    { words: "index", does: "The same, for the chunks whose name contains index" }
  ])
)

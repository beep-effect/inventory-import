/**
 * `lighthouse`: Lighthouse on the production build, mobile then desktop, in under a minute. Reports:
 * .scratch/lighthouse/ (ignored).
 *   bun run lighthouse              the page at /
 *   bun run lighthouse -- /review   another path the app routes
 * Needs Chromium or Chrome (CHROME_PATH, default /usr/bin/chromium); the preview listens on LH_PORT (4173). Prints
 * each category score per preset and every audit that scored below 90, with the element it names. Performance moves a
 * few points between runs on a busy machine.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Schedule from "effect/Schedule"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed, ToolExited } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { lighthouseArgs, presets, reportFolder, reportsLine, summaryLines } from "./Lighthouse.rules.ts"

/** An environment variable with the value it has when it is not set. */
const setOr = (input: { readonly name: string; readonly otherwise: string }) =>
  Config.String(input.name).pipe(
    Config.withDefault(input.otherwise),
    Effect.orElseSucceed(() => input.otherwise)
  )

/** Whether the preview answers its page: a 2xx or a redirect, as `curl -sf` takes one. */
const answers = (url: string) =>
  HttpClient.execute(HttpClientRequest.get(url)).pipe(
    Effect.map((response) => response.status < 400),
    Effect.orElseSucceed(() => false)
  )

/**
 * The build, its preview started in the background, then Lighthouse on each preset and the summary of its reports.
 * The preview is stopped when the command ends, however it ends.
 *
 * @category commands
 */
export const lighthouse = Effect.fn("lighthouse.run")(function* (input: {
  readonly path: string
}): Effect.fn.Return<
  void,
  CommandFailed | ToolExited | ToolUnstarted,
  App | FileSystem.FileSystem | HttpClient.HttpClient
> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const port = yield* setOr({ name: "LH_PORT", otherwise: "4173" })
  const chrome = yield* setOr({ name: "CHROME_PATH", otherwise: "/usr/bin/chromium" })
  const out = app.file(reportFolder)
  yield* fs
    .makeDirectory(out, { recursive: true })
    .pipe(
      Effect.mapError((cause) =>
        CommandFailed.make({ file: out, message: `${out} could not be made: ${cause.message}` })
      )
    )
  const vite = yield* app.installed(".bin/vite")

  // The build's own output is left out, as `vite build >/dev/null` did; what it says on standard error is kept.
  const build = yield* app.capture({ command: vite, args: ["build"], env: {} })
  yield* app.writeErr(build.stderr)
  if (build.code !== 0) return yield* ToolExited.make({ tool: "vite", code: build.code })

  yield* Effect.scoped(
    Effect.gen(function* () {
      yield* app.started({
        tool: { command: vite, args: ["preview", "--port", port, "--strictPort"], env: {} },
        log: app.file(reportFolder, "preview.log")
      })
      yield* answers(`http://localhost:${port}/`).pipe(
        Effect.repeat({ schedule: Schedule.spaced("500 millis"), until: (ok) => ok })
      )
      yield* Effect.forEach(
        presets,
        Effect.fnUntraced(function* (preset): Effect.fn.Return<void, ToolExited | ToolUnstarted, App> {
          const code = yield* app.attach({
            command: "bunx",
            args: lighthouseArgs({ url: `http://localhost:${port}${input.path}`, preset }),
            env: { CHROME_PATH: chrome }
          })
          if (code !== 0) return yield* ToolExited.make({ tool: "lighthouse", code })
        }),
        { concurrency: 1, discard: true }
      )
    })
  )

  yield* Effect.forEach(
    presets,
    Effect.fnUntraced(function* (preset): Effect.fn.Return<void, CommandFailed, FileSystem.FileSystem> {
      const file = app.file(reportFolder, `${preset}.report.json`)
      const text = yield* fs
        .readFileString(file)
        .pipe(
          Effect.mapError((cause) =>
            CommandFailed.make({ file: file, message: `${file} could not be read: ${cause.message}` })
          )
        )
      const lines = yield* summaryLines({ preset, text })
      yield* Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true })
    }),
    { concurrency: 1, discard: true }
  )
  yield* Console.log(reportsLine)
})

const path = Argument.String("path").pipe(
  Argument.withDescription("The path of the page, as the app routes it (/review)"),
  Argument.withDefault("/")
)

/**
 * `lighthouse [path]`.
 *
 * @category commands
 */
export const lighthouseCommand = Command.make("lighthouse", { path }, (input) => lighthouse(input)).pipe(
  Command.withDescription(
    "Run Lighthouse on the production build, mobile then desktop, and print what scored below 90"
  ),
  examples([
    { does: "Scores the first page of the production build, mobile then desktop" },
    { words: "/review", does: "Scores the review page" }
  ])
)

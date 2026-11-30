/**
 * The runner a `ci` step hands its results to: GitHub Actions' files for a step's outputs (`GITHUB_OUTPUT`), the job's
 * variables (`GITHUB_ENV`) and the run's summary (`GITHUB_STEP_SUMMARY`). Each is appended to the file its variable
 * names, as `echo … >> "$GITHUB_OUTPUT"` did; where the variable is not set (a workstation) the same lines are printed
 * on standard output instead, so every step runs there too.
 *
 * The one thing not to break: a secret is written to the file as it is and never printed; on a workstation its line
 * shows `<redacted>` in its place.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"

import { RepoError } from "../../Cli.errors.ts"
import { RunnerLine } from "./Ci.schema.ts"

const $I = $RepoCliId.create("commands/Ci/Runner.service")

/**
 * What a step hands the runner.
 *
 * @category services
 */
export interface RunnerShape {
  /** Adds lines to the step's outputs (`GITHUB_OUTPUT`). */
  readonly output: (lines: ReadonlyArray<RunnerLine>) => Effect.Effect<void, RepoError>
  /** Adds lines to the variables of the job's later steps (`GITHUB_ENV`). */
  readonly env: (lines: ReadonlyArray<RunnerLine>) => Effect.Effect<void, RepoError>
  /** Adds Markdown to the run's summary (`GITHUB_STEP_SUMMARY`), as it is. */
  readonly summary: (markdown: string) => Effect.Effect<void, RepoError>
}

/**
 * The runner's files, or standard output where there are none.
 *
 * @category services
 */
export class Runner extends Context.Service<Runner, RunnerShape>()($I`Runner`) {}

/** A line as the file holds it. */
const written: (line: RunnerLine) => string = RunnerLine.match({
  Plain: ({ name, value }) => `${name}=${value}`,
  Secret: ({ name, value }) => `${name}=${Redacted.value(value)}`
})

/** A line as a workstation is shown it: a secret's value is not. */
const shown: (line: RunnerLine) => string = RunnerLine.match({
  Plain: ({ name, value }) => `${name}=${value}`,
  Secret: ({ name }) => `${name}=<redacted>`
})

/**
 * The real runner: the file each variable names, read when the step writes, or standard output.
 *
 * @category layers
 */
export const RunnerLive: Layer.Layer<Runner, never, FileSystem.FileSystem> = Layer.effect(
  Runner,
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem

    /** The file a variable names, when it is set and not empty. */
    const fileOf = (variable: string) =>
      Config.String(variable).pipe(
        Config.option,
        Effect.map(O.filter(Str.isNonEmpty)),
        Effect.orElseSucceed(() => O.none<string>())
      )

    /** Appends `text` to the file `variable` names, or prints `shown` when it names none. */
    const append = Effect.fn("Runner.append")(function* (target: {
      readonly variable: string
      readonly text: string
      readonly shown: ReadonlyArray<string>
    }): Effect.fn.Return<void, RepoError> {
      const file = yield* fileOf(target.variable)
      if (O.isNone(file)) {
        return yield* Effect.forEach(target.shown, (line) => Console.log(line), { concurrency: 1, discard: true })
      }
      yield* fs.writeFileString(file.value, target.text, { flag: "a" }).pipe(
        Effect.mapError((cause) =>
          RepoError.make({
            path: file.value,
            message: `${target.variable} (${file.value}) could not be written: ${Formatter.format(cause)}`
          })
        )
      )
    })

    const lines = (variable: string) => (given: ReadonlyArray<RunnerLine>) =>
      append({
        variable,
        text: A.join(
          A.map(given, (line) => `${written(line)}\n`),
          ""
        ),
        shown: A.map(given, shown)
      })

    const output: RunnerShape["output"] = lines("GITHUB_OUTPUT")
    const env: RunnerShape["env"] = lines("GITHUB_ENV")
    const summary: RunnerShape["summary"] = (markdown) =>
      append({ variable: "GITHUB_STEP_SUMMARY", text: markdown, shown: A.of(Str.replace(/\n$/, "")(markdown)) })

    return Runner.of({ output, env, summary })
  })
)

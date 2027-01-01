/**
 * What the offline journeys share: the browser and evidence folder a run starts with, and the words its failures end
 * with.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { App } from "../../App.service.ts"
import type { Checkpoint, Ran } from "./Evidence.task.ts"
import { beginEvidence, publishEvidence } from "./Evidence.task.ts"
import type { BrowserMissing } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { Journey, journeyFailures } from "./Journey.service.ts"

/** What runs: the commit, whether the tree holds anything else, the browser and the time. */
const whatRuns = Effect.fnUntraced(function* (executablePath: string): Effect.fn.Return<Ran, JourneyFailed, App> {
  const app = yield* App
  const said = Effect.fnUntraced(function* (tool: {
    readonly command: string
    readonly args: ReadonlyArray<string>
  }): Effect.fn.Return<string, JourneyFailed> {
    const { code, stdout } = yield* app.capture({ ...tool, env: {} }).pipe(JourneyFailed.mapError())
    if (code !== 0) return yield* JourneyFailed.make({ message: "The run could not name its commit and its browser." })
    return Str.trim(stdout)
  })
  const startedAt = yield* DateTime.now.pipe(Effect.map(DateTime.formatIso))
  const commit = yield* said({ command: "git", args: ["rev-parse", "HEAD"] })
  const changes = yield* said({ command: "git", args: ["status", "--porcelain"] })
  const chromium = yield* said({ command: executablePath, args: ["--version"] })
  return { commit, cleanTree: Str.isEmpty(changes), chromium, startedAt }
})

/**
 * Find the browser, make a new evidence folder for the named journey and begin its record. Each `mark` is written to the
 * record and printed. `publish` writes the final record with what ran.
 *
 * @category programs
 */
export const beginRehearsal = Effect.fn("journey.beginRehearsal")(function* (name: string): Effect.fn.Return<
  {
    readonly executablePath: string
    readonly folder: string
    readonly mark: Checkpoint
    readonly publish: (input: {
      readonly record: Readonly<Record<string, unknown>>
      readonly report: string
    }) => Effect.Effect<void, JourneyFailed, FileSystem.FileSystem>
  },
  BrowserMissing | JourneyFailed,
  App | FileSystem.FileSystem | Journey | Scope.Scope
> {
  const executablePath = yield* (yield* Journey).browser
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const folder = app.file("../../.scratch/shots", name, "run-" + SecureRandom.uuidV4Unsafe())
  yield* fs.makeDirectory(folder, { recursive: true }).pipe(JourneyFailed.mapError())
  yield* Console.log("Evidence in " + folder)
  const ran = yield* whatRuns(executablePath)
  const checkpoint = yield* beginEvidence({ folder, ran: O.some(ran) })
  return {
    executablePath,
    folder,
    mark: (step) => checkpoint(step).pipe(Effect.andThen(Console.log(step))),
    publish: ({ record, report }) =>
      publishEvidence({ folder, json: Formatter.formatJson({ ...record, ran }, { space: 2 }), report })
  }
})

/**
 * The failures an offline journey ends with, for `Effect.catchTags`. A browser error is not quoted, since it can hold
 * typed text.
 *
 * @category constructors
 */
export const rehearsalFailures = (name: string) => {
  const { BrowserMissing, StepThrew, JourneyFailed } = journeyFailures({
    name,
    stepMessage: () => "A local browser step failed. See the last recorded checkpoint."
  })
  return { BrowserMissing, StepThrew, JourneyFailed }
}

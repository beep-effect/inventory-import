/**
 * What the offline journeys share: the browser and evidence folder a run starts with, and the words its failures end
 * with.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { App } from "../../App.service.ts"
import type { Checkpoint } from "./Evidence.task.ts"
import { beginEvidence } from "./Evidence.task.ts"
import type { BrowserMissing } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { Journey, journeyFailures } from "./Journey.service.ts"

/**
 * Find the browser, make a new evidence folder for the named journey and begin its record. Each `mark` is written to the
 * record and printed.
 *
 * @category programs
 */
export const beginRehearsal = Effect.fn("journey.beginRehearsal")(function* (
  name: string
): Effect.fn.Return<
  { readonly executablePath: string; readonly folder: string; readonly mark: Checkpoint },
  BrowserMissing | JourneyFailed,
  App | FileSystem.FileSystem | Journey | Scope.Scope
> {
  const executablePath = yield* (yield* Journey).browser
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const folder = app.file("../../.scratch/shots", name, "run-" + SecureRandom.uuidV4Unsafe())
  yield* fs.makeDirectory(folder, { recursive: true }).pipe(JourneyFailed.mapError())
  yield* Console.log("Evidence in " + folder)
  const checkpoint = yield* beginEvidence(folder)
  return { executablePath, folder, mark: (step) => checkpoint(step).pipe(Effect.andThen(Console.log(step))) }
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

/**
 * One synthetic file taken through the page, phase by phase, each with its own time, peak memory and stored bytes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import type * as Scope from "effect/Scope"
import type * as Digest from "effect/crypto/Digest"

import type { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import type { BrowserMissing, StepThrew } from "../Journey/Journey.errors.ts"
import { JourneyFailed } from "../Journey/Journey.errors.ts"
import type { Journey } from "../Journey/Journey.service.ts"
import type { Profile, Session } from "../Journey/OfflineBrowser.task.ts"
import { step } from "../Journey/Sample.task.ts"
import { asked, conditions, measureFolder, measureProfile, measured } from "./MeasureSession.task.ts"
import { measureSite } from "./MeasureSite.task.ts"
import type { Measured, MeasuredKind, Phase } from "./OfflineMeasure.schema.ts"
import { Ask, FileReading, Outcome } from "./OfflineMeasure.schema.ts"
import { syntheticInventory } from "./SyntheticInventory.task.ts"

const moreEdits = 9

/**
 * Load the page, also a second time in the same browser, and choose the file on it.
 *
 * @category programs
 */
export const loaded = Effect.fn("OfflineMeasure.loaded")(function* (input: {
  readonly session: Session
  readonly path: string
}): Effect.fn.Return<void, JourneyFailed | StepThrew> {
  const { path, session } = input
  yield* session.navigate
  yield* step(() => session.page.waitForFunction(() => "offlineMeasure" in window))
  yield* step(() => session.page.locator("input[type=file]").setInputFiles(path))
})

/**
 * Open the page in a session and give it the file, as a person's choice does.
 *
 * @category programs
 */
export const opened = Effect.fn("OfflineMeasure.opened")(function* (input: {
  readonly profile: Profile
  readonly path: string
}): Effect.fn.Return<Session, JourneyFailed | StepThrew, Scope.Scope> {
  const session = yield* input.profile.open(false)
  yield* loaded({ session, path: input.path })
  return session
})

/**
 * A step the record does not time. Anything but success ends the run, since nothing after it would mean anything.
 *
 * @category programs
 */
export const required = Effect.fn("OfflineMeasure.required")(function* (input: {
  readonly session: Session
  readonly ask: Ask
}): Effect.fn.Return<void, JourneyFailed> {
  const outcome = yield* asked(input)
  if (Outcome.guards.Refused(outcome))
    return yield* JourneyFailed.make({ message: `${input.ask._tag} did not work: ${outcome.why}` })
})

/** Nine more saves, one after another, as one outcome: the time of all, and the first refusal if there is one. */
const editsMore = Effect.fnUntraced(function* (session: Session): Effect.fn.Return<Outcome, JourneyFailed> {
  let outcome = yield* asked({ session, ask: Ask.cases.Edit.make({ nth: 1 }) })
  for (let nth = 2; nth <= moreEdits && Outcome.guards.Done(outcome); nth++) {
    const next = yield* asked({ session, ask: Ask.cases.Edit.make({ nth }) })
    outcome = { ...next, took: Duration.sum(outcome.took, next.took) }
  }
  return outcome
})

/**
 * Run the phases in order and stop after the first that was refused: what comes after would measure something else.
 *
 * @category programs
 */
export const untilRefused = Effect.fn("OfflineMeasure.untilRefused")(function* <E, R>(
  phases: ReadonlyArray<Effect.Effect<Measured, E, R>>
): Effect.fn.Return<ReadonlyArray<Measured>, E, R> {
  let reached = A.empty<Measured>()
  for (const phase of phases) {
    const one = yield* phase
    yield* Console.error(`${one.phase}: ${one.outcome._tag} in ${Duration.format(one.outcome.took)}`)
    reached = A.append(reached, one)
    if (Outcome.guards.Refused(one.outcome)) break
  }
  return reached
})

const endedWell = (phases: ReadonlyArray<Measured>): boolean =>
  A.every(phases, ({ outcome }) => Outcome.guards.Done(outcome))

const firstSession = Effect.fnUntraced(function* (input: {
  readonly kind: MeasuredKind
  readonly session: Session
}): Effect.fn.Return<ReadonlyArray<Measured>, JourneyFailed | StepThrew, FileSystem.FileSystem> {
  const { kind, session } = input
  const phase = (one: { readonly phase: Phase; readonly ask: Ask }) =>
    measured({ session, phase: one.phase, run: asked({ session, ask: one.ask }) })
  const review = phase({ phase: "Review", ask: Ask.cases.Review.make({}) })
  const read = yield* untilRefused([phase({ phase: "Read", ask: Ask.cases.Read.make({}) })])
  if (!endedWell(read)) return read
  yield* required({ session, ask: Ask.cases.Enroll.make({ feed: false }) })
  yield* required({ session, ask: Ask.cases.Open.make({}) })
  // The app's own path from a chosen file to a draft takes no workbook yet, so one is saved with the worker alone.
  const saving = {
    Csv: phase({ phase: "Choose", ask: Ask.cases.Choose.make({}) }),
    Workbook: phase({ phase: "Keep", ask: Ask.cases.Keep.make({}) })
  }
  const saved = yield* untilRefused([
    saving[kind],
    review,
    phase({ phase: "FirstEdit", ask: Ask.cases.Edit.make({ nth: 0 }) }),
    measured({ session, phase: "NineMoreEdits", run: editsMore(session) })
  ])
  return A.appendAll(read, saved)
})

const reopening = Effect.fnUntraced(function* (input: {
  readonly profile: Profile
  readonly path: string
}): Effect.fn.Return<ReadonlyArray<Measured>, JourneyFailed | StepThrew, FileSystem.FileSystem | Scope.Scope> {
  const session = yield* opened(input)
  const last = yield* untilRefused([
    measured({ session, phase: "Reopen", run: asked({ session, ask: Ask.cases.Open.make({}) }) })
  ])
  yield* session.close
  return last
})

/**
 * Take one file through a fresh profile and give the record.
 *
 * @category programs
 */
export const readingOf = Effect.fn("OfflineMeasure.readingOf")(function* (input: {
  readonly kind: MeasuredKind
  readonly bytes: Uint8Array
  readonly rows: number
}): Effect.fn.Return<
  FileReading,
  BrowserMissing | JourneyFailed | StepThrew | ToolUnstarted,
  App | Digest.Digest | FileSystem.FileSystem | Journey | Scope.Scope
> {
  const { bytes, kind, rows } = input
  const machine = yield* conditions
  const fs = yield* FileSystem.FileSystem
  const folder = yield* measureFolder
  const path = `${folder}/${kind === "Csv" ? "measured.csv" : "measured.xlsx"}`
  yield* fs.writeFile(path, bytes).pipe(JourneyFailed.mapError())
  const inventory = yield* syntheticInventory(0).pipe(JourneyFailed.mapError())
  const origin = yield* measureSite({ folder, file: bytes, inventory })
  const profile = yield* measureProfile({ folder, origin })
  const session = yield* opened({ profile, path })
  const first = yield* firstSession({ kind, session })
  yield* session.close
  const again = endedWell(first) ? yield* reopening({ profile, path }) : []
  const conditionsThen = yield* machine(session.version)
  return FileReading.make({
    kind,
    rows: Num.max(0, rows),
    size: ByteSize.bytes(bytes.length),
    conditions: conditionsThen,
    phases: A.appendAll(first, again)
  })
}, Effect.scoped)

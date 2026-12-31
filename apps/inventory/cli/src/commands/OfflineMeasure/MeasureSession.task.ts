/**
 * One Chromium profile on disk for one record: what is asked of the page, what the process list says of its memory,
 * and the machine it all ran on.
 *
 * @packageDocumentation
 */

import * as Os from "node:os"

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { App } from "../../App.service.ts"
import type { ToolUnstarted } from "../../Cli.errors.ts"
import type { StepThrew } from "../Journey/Journey.errors.ts"
import type { BrowserMissing } from "../Journey/Journey.errors.ts"
import { JourneyFailed } from "../Journey/Journey.errors.ts"
import { Journey } from "../Journey/Journey.service.ts"
import type { Profile, Session } from "../Journey/OfflineBrowser.task.ts"
import { offlineProfile, storageEstimate } from "../Journey/OfflineBrowser.task.ts"
import { step } from "../Journey/Sample.task.ts"
import type { Phase } from "./OfflineMeasure.schema.ts"
import { Ask, Conditions, Measured, Outcome } from "./OfflineMeasure.schema.ts"

/**
 * A folder on disk for the run's page, file and browser profile, deleted with everything in it when the scope closes.
 *
 * **Details**
 *
 * It is under the repository's ignored `.scratch/`, not in the system's temporary folder, which is memory on some
 * machines: a profile there would count stored bytes as memory.
 *
 * @category programs
 */
export const measureFolder = Effect.gen(function* () {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const directory = app.file("../../.scratch/offline-measure")
  yield* fs.makeDirectory(directory, { recursive: true }).pipe(JourneyFailed.mapError())
  return yield* fs.makeTempDirectoryScoped({ directory, prefix: "run-" }).pipe(JourneyFailed.mapError())
})

/**
 * The journey's own profile, kept in the run's folder.
 *
 * @category programs
 */
export const measureProfile = Effect.fn("OfflineMeasure.profile")(function* (input: {
  readonly folder: string
  readonly origin: string
  readonly feed?: boolean
}): Effect.fn.Return<Profile, JourneyFailed | BrowserMissing, Journey | FileSystem.FileSystem | Scope.Scope> {
  const { feed = false, folder, origin } = input
  const executablePath = yield* (yield* Journey).browser
  const fs = yield* FileSystem.FileSystem
  const onDisk = FileSystem.FileSystem.of({
    ...fs,
    makeTempDirectoryScoped: Effect.fnUntraced(function* (options): Effect.fn.Return<
      string,
      PlatformError.PlatformError,
      Scope.Scope
    > {
      return yield* fs.makeTempDirectoryScoped({ ...options, directory: folder })
    })
  })
  return yield* offlineProfile({ origin, executablePath, feed }).pipe(
    Effect.provideService(FileSystem.FileSystem, onDisk)
  )
})

const answerOf = Effect.fnUntraced(function* (input: {
  readonly session: Session
  readonly wire: Ask.Encoded
}): Effect.fn.Return<unknown, StepThrew> {
  const { page } = input.session
  yield* step(() => page.evaluate((ask) => window.offlineMeasure(ask), input.wire))
  // No limit here: the caller sets the one there is.
  const answer = yield* step(() => page.waitForFunction(() => window.offlineAnswer, undefined, { timeout: 0 }))
  return yield* step(() => answer.jsonValue())
})

/**
 * Ask the page and wait for its answer. A page or browser that went away is a refusal with what the browser said.
 *
 * @category programs
 */
export const asked = Effect.fn("OfflineMeasure.asked")(function* (input: {
  readonly session: Session
  readonly ask: Ask
}): Effect.fn.Return<Outcome, JourneyFailed> {
  const wire = yield* Ask.encodeEffect(input.ask).pipe(JourneyFailed.mapError())
  const start = yield* Clock.currentTimeMillis
  const answer = yield* answerOf({ session: input.session, wire }).pipe(
    Effect.timeoutOption("10 minutes"),
    Effect.result
  )
  return yield* Effect.fromResult(answer).pipe(
    Effect.flatMap(Effect.fromOption),
    Effect.flatMap(Outcome.decodeUnknownEffect),
    Effect.catch(
      Effect.fnUntraced(function* (error): Effect.fn.Return<Outcome> {
        const took = Duration.millis((yield* Clock.currentTimeMillis) - start)
        const said = error._tag === "StepThrew" ? firstLine(error.thrown) : "No readable answer within 10 minutes"
        return Outcome.cases.Refused.make({ took, why: said })
      })
    )
  )
})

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

/** What a browser said when it failed, without the lines that say where. */
export const firstLine = (thrown: unknown): string =>
  thrown instanceof Error ? A.headNonEmpty(Str.split(thrown.message, "\n")) : "The browser failed"

// Writing 5 to clear_refs starts a process's memory high-water mark again from what it holds now.
const restartPeaks = Effect.fnUntraced(function* (
  session: Session
): Effect.fn.Return<void, JourneyFailed | StepThrew, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const browser = session.context.browser()
  if (browser === null) return yield* JourneyFailed.make({ message: "Chromium did not expose its process." })
  const cdp = yield* step(() => browser.newBrowserCDPSession())
  const { processInfo } = yield* step(() => cdp.send("SystemInfo.getProcessInfo"))
  yield* step(() => cdp.detach())
  yield* Effect.forEach(
    A.filter(processInfo, (process) => process.type === "renderer"),
    ({ id }) => fs.writeFileString(`/proc/${id}/clear_refs`, "5").pipe(JourneyFailed.mapError()),
    { concurrency: 1, discard: true }
  )
})

/**
 * Run one phase and read its own peak memory and the bytes stored after it.
 *
 * @category programs
 */
export const measured = Effect.fn("OfflineMeasure.measured")(function* (input: {
  readonly session: Session
  readonly phase: Phase
  readonly run: Effect.Effect<Outcome, JourneyFailed>
}): Effect.fn.Return<Measured, JourneyFailed | StepThrew, FileSystem.FileSystem> {
  const { phase, run, session } = input
  yield* restartPeaks(session)
  const outcome = yield* run
  // A renderer that crashed has no memory to read. The outcome already says so.
  const memory = yield* Effect.option(session.memory)
  return Measured.make({
    phase,
    outcome,
    peak: O.map(memory, (read) => ByteSize.kibibytes(read.largestRendererPeakKiB)),
    stored: O.map(memory, (read) => ByteSize.bytes(read.originUsageBytes))
  })
})

/**
 * What the browser says this origin stores now.
 *
 * @category programs
 */
export const storedBytes = Effect.fn("OfflineMeasure.storedBytes")(function* (
  session: Session
): Effect.fn.Return<ByteSize.ByteSize, JourneyFailed | StepThrew> {
  const { usage } = yield* storageEstimate(session.page)
  if (usage === undefined) return yield* JourneyFailed.make({ message: "The browser gave no storage estimate." })
  return ByteSize.bytes(usage)
})

interface MemoryNow {
  readonly spare: ByteSize.ByteSize
  /** Percent of the last ten seconds in which some program waited for memory. */
  readonly pressure: number
  /** Microseconds some program has waited for memory since the machine started. */
  readonly waited: number
  readonly at: number
}

const memoryNow = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const number = (input: { readonly text: string; readonly found: RegExp }) =>
    Str.match(input.found)(input.text).pipe(O.flatMap(A.get(1)), O.map(Number))
  const meminfo = yield* fs.readFileString("/proc/meminfo").pipe(JourneyFailed.mapError())
  const waits = yield* fs.readFileString("/proc/pressure/memory").pipe(JourneyFailed.mapError())
  const at = yield* Clock.currentTimeMillis
  const found = O.all({
    spare: O.map(number({ text: meminfo, found: /^MemAvailable:\s+(\d+) kB$/m }), ByteSize.kibibytes),
    pressure: number({ text: waits, found: /^some avg10=([\d.]+)/m }),
    waited: number({ text: waits, found: /^some .*total=(\d+)$/m }),
    at: O.some(at)
  })
  return yield* Effect.fromOption(found).pipe(
    Effect.mapError(() => JourneyFailed.make({ message: "Memory can be measured on Linux only." }))
  )
})

/** The share of the time between two looks in which some program waited for memory, in percent. */
const waitedBetween = (input: { readonly before: MemoryNow; readonly after: MemoryNow }): number =>
  (input.after.waited - input.before.waited) / 10 / Num.max(1, input.after.at - input.before.at)

/**
 * The machine and the commit, read before the browser starts so its own load is not counted. Gives what finishes the
 * record once the browser is closed: the memory left then, and how long programs waited for memory in between.
 *
 * @category programs
 */
export const conditions = Effect.gen(function* () {
  const app = yield* App
  const git = (args: ReadonlyArray<string>): Effect.Effect<string, ToolUnstarted> =>
    app.capture({ command: "git", args, env: {} }).pipe(Effect.map(({ stdout }) => Str.trim(stdout)))
  const commit = yield* git(["rev-parse", "HEAD"])
  const status = yield* git(["status", "--porcelain", "--untracked-files=no"])
  const load = Os.loadavg()[0] ?? 0
  const before = yield* memoryNow
  return Effect.fnUntraced(function* (
    browser: string
  ): Effect.fn.Return<Conditions, JourneyFailed, FileSystem.FileSystem> {
    const after = yield* memoryNow
    return Conditions.make({
      commit,
      changed: Str.isNonEmpty(status),
      browser: `Chromium ${browser}`,
      system: `${Os.type()} ${Os.release()} ${Os.arch()}`,
      processors: Os.availableParallelism(),
      memory: ByteSize.bytes(Os.totalmem()),
      spare: before.spare,
      spareAfter: after.spare,
      pressure: before.pressure,
      pressureAfter: after.pressure,
      waited: waitedBetween({ before, after }),
      load,
      method:
        "Linux only. Peak is the highest resident memory of the largest renderer process since the phase began, workers " +
        "included. Stored bytes are the browser's estimate for the origin, the kept file included."
    })
  })
})

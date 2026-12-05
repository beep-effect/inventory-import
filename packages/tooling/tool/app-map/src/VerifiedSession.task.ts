/**
 * Close the sign-in browser, verify its persisted session on reopening, and then enter the recording phase.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { BrowserContext } from "playwright-core"

import { serveCleanup } from "./CleanupControl.task.ts"
import { cleanupHttpRecords } from "./HttpCleanup.task.ts"
import { openOwnedBrowser } from "./OwnedBrowser.task.ts"
import { makeRawFolder } from "./RawFolder.task.ts"
import { RecordJournal, type RecordJournalError, type RecordJournalShape } from "./RecordJournal.service.ts"
import { sessionLock } from "./SessionLock.task.ts"
import type { SessionPace } from "./SessionPace.task.ts"
import { makeSessionPace } from "./SessionPace.task.ts"
import type { Target } from "./Target.schema.ts"

const sessionCheck = S.fromJsonString(
  S.Struct({
    checkedAt: S.String,
    signedIn: S.Boolean,
    landingSurface: S.NonEmptyString
  })
)

interface Landing {
  readonly signedIn: boolean
  /** The fixed surface label identified by the check, without URL parameters or account data. */
  readonly landingSurface: string
}

/**
 * Install the caller's request policy while offline on both launches. Keep the target lease as the
 * first browser closes and the second launch reuses its private profile. The raw directory retains
 * the small verification receipt even when the signed-in state was lost.
 *
 * @category programs
 */
export const withVerifiedSession = Effect.fn("Map.withVerifiedSession")(function* <A, E, R>(input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly headless: boolean
  readonly onDirectory?: (directory: string) => void
  readonly installGuard: (
    context: BrowserContext,
    pace: SessionPace,
    journal?: RecordJournalShape
  ) => Effect.Effect<void, E, R>
  readonly signIn: (context: BrowserContext, pace: SessionPace) => Effect.Effect<void, E, R>
  readonly inspect: (context: BrowserContext, pace: SessionPace) => Effect.Effect<Landing, E, R>
  readonly record: (
    context: BrowserContext,
    directory: string,
    pace: SessionPace,
    journal?: RecordJournalShape
  ) => Effect.Effect<A, E, R>
}): Effect.fn.Return<
  { readonly receipt: string; readonly result: A },
  E | string | ReadonlyArray<string> | PlatformError.PlatformError | RecordJournalError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope | R
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const directory = yield* makeRawFolder({ raw: input.target.folders.raw, targetDirectory: input.targetDirectory })
  input.onDirectory?.(directory)
  const pace = yield* makeSessionPace(input.target)
  const lease = yield* sessionLock({ lock: input.target.folders.lock, targetDirectory: input.targetDirectory })
  const open = Effect.gen(function* () {
    const context = yield* openOwnedBrowser({
      raw: directory,
      targetDirectory: input.targetDirectory,
      lease,
      lock: input.target.folders.lock,
      offline: true,
      headless: input.headless
    })
    const journal =
      input.target.folders.records === undefined || input.target.prefix === undefined
        ? undefined
        : yield* RecordJournal.pipe(Effect.provide(RecordJournal.layer(input.target)))
    yield* input.installGuard(context, pace, journal)
    yield* Effect.tryPromise({
      try: () => context.setOffline(false),
      catch: () => "Could not enable the guarded browser."
    })
    return { context, journal }
  })
  yield* open.pipe(
    Effect.flatMap(({ context }) => input.signIn(context, pace)),
    Effect.scoped
  )
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const { context, journal } = yield* open
      const landing = yield* input.inspect(context, pace)
      const now = yield* DateTime.now
      const encoded = yield* S.encodeEffect(sessionCheck)({
        checkedAt: DateTime.formatIso(now),
        signedIn: landing.signedIn,
        landingSurface: landing.landingSurface
      }).pipe(Effect.mapError(() => "The reopened session needs a named landing surface."))
      const receipt = paths.join(directory, "session-check.json")
      const pending = paths.join(directory, "incomplete-session-check.json")
      yield* fs.writeFileString(pending, encoded, { flag: "wx", mode: 0o600 })
      yield* fs.rename(pending, receipt)
      if (!landing.signedIn) return yield* Effect.fail("The reopened browser is signed out. See " + receipt)
      if (input.target.httpCleanup !== undefined && journal !== undefined) {
        yield* serveCleanup(
          input.target,
          cleanupHttpRecords({ target: input.target, context, pace }).pipe(
            Effect.provideService(RecordJournal, journal)
          )
        )
      }
      const result = yield* input.record(context, directory, pace, journal)
      return { receipt, result }
    })
  )
}, Effect.scoped)

/**
 * Close the sign-in browser, verify its persisted session on reopening, and then enter the recording phase.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { BrowserContext } from "playwright-core"

import { withStatics } from "@beep/schema/SchemaUtils"

import { serveCleanup } from "./CleanupControl.task.ts"
import type { DriverEndpoint } from "./DriverEndpoint.schema.ts"
import { DriverRelay } from "./DriverRelay.service.ts"
import { DriverRelayLive } from "./DriverRelay.task.ts"
import { cleanupHttpRecords } from "./HttpCleanup.task.ts"
import { launchSettings, openOwnedBrowser, resumeProfile } from "./OwnedBrowser.task.ts"
import { makeRawFolder } from "./RawFolder.task.ts"
import type { RecordJournalError, RecordJournalShape } from "./RecordJournal.service.ts"
import { RecordJournal } from "./RecordJournal.service.ts"
import { sessionLock } from "./SessionLock.task.ts"
import type { SessionPace } from "./SessionPace.task.ts"
import { makeSessionPace } from "./SessionPace.task.ts"
import type { Target } from "./Target.schema.ts"

const SessionCheckFromJson = S.fromJsonString(
  S.Struct({
    checkedAt: S.String,
    signedIn: S.Boolean,
    landingSurface: S.NonEmptyString
  })
).pipe(withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) })))

interface BrowserSession {
  readonly context: BrowserContext
  readonly pace: SessionPace
}

interface JournaledSession extends BrowserSession {
  readonly journal: RecordJournalShape | undefined
}

interface RecordingSession extends JournaledSession {
  /** The run's raw directory, which already holds the session check receipt. */
  readonly directory: string
  /** Where a driver attaches to the recording browser, when the caller asked for it. */
  readonly driverEndpoint: O.Option<DriverEndpoint>
}

interface Landing {
  readonly signedIn: boolean
  /** The fixed surface label identified by the check, without URL parameters or account data. */
  readonly landingSurface: string
}

// Keep the Bun listener in the recording scope. Tests give the same relay a Node HTTP layer.
const startDriver = Effect.fnUntraced(function* (
  context: BrowserContext
): Effect.fn.Return<
  { readonly endpoint: DriverEndpoint; readonly refused: Effect.Effect<never, string> },
  string,
  Scope.Scope
> {
  const BunHttpServer = yield* Effect.promise(() => import("@effect/platform-bun/BunHttpServer"))
  const services = yield* Layer.build(
    DriverRelayLive.pipe(Layer.provide(BunHttpServer.layerServer({ hostname: "127.0.0.1", port: 0 })))
  ).pipe(Effect.mapError(() => "Could not start the loopback driver relay."))
  return yield* DriverRelay.use((relay) => relay.open(context)).pipe(Effect.provideContext(services))
})

/**
 * Run a session that the person signs in to in one browser and that records in a second, verified on its landing page
 *
 * **Details**
 *
 * The caller's request policy is installed while offline on both launches. The target lease is kept as the first
 * browser closes, and the second launch reuses its private profile. The raw directory retains the small verification
 * receipt even when the signed-in state was lost.
 *
 * Only the sign-in browser may open on the person's own screen (`signInOnScreen`); the recording browser opens on the
 * hidden display, and a run that cannot open it there is refused before the sign-in browser opens.
 *
 * @category programs
 */
export const withVerifiedSession = Effect.fn("Map.withVerifiedSession")(function* <A, E, R>(input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly headless: boolean
  readonly signInOnScreen?: boolean
  /** Publish a loopback relay only after the recording browser passes the landing check. */
  readonly driverEndpoint?: boolean
  /** Both launches use owner-side transport for capture. */
  readonly ownerTransport?: boolean
  readonly onDriverRefusal?: (reason: string) => void
  readonly onDirectory?: (directory: string) => void
  /** An earlier run of the same target whose browser profile, and the session it holds, this run starts from. */
  readonly resume?: string | undefined
  readonly installGuard: (session: JournaledSession) => Effect.Effect<void, E, R>
  readonly signIn: (session: BrowserSession) => Effect.Effect<void, E, R>
  readonly inspect: (session: BrowserSession) => Effect.Effect<Landing, E, R>
  readonly record: (session: RecordingSession) => Effect.Effect<A, E, R>
}): Effect.fn.Return<
  { readonly receipt: string; readonly result: A },
  E | string | ReadonlyArray<string> | PlatformError.PlatformError | RecordJournalError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope | R
> {
  // The recording browser always opens hidden: a run that cannot open it there stops before the person signs in.
  yield* launchSettings({ headless: input.headless, onScreen: false })
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const directory = yield* makeRawFolder({ raw: input.target.folders.raw, targetDirectory: input.targetDirectory })
  input.onDirectory?.(directory)
  const pace = yield* makeSessionPace(input.target)
  const lease = yield* sessionLock({ lock: input.target.folders.lock, targetDirectory: input.targetDirectory })
  // Under the lock: no other run of this target has the earlier profile open while it is copied.
  if (input.resume !== undefined) yield* resumeProfile({ run: input.resume, directory })
  const open = Effect.fnUntraced(function* ({
    onScreen
  }: {
    readonly onScreen: boolean
  }): Effect.fn.Return<
    JournaledSession,
    E | string | ReadonlyArray<string> | PlatformError.PlatformError | RecordJournalError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope | R
  > {
    const context = yield* openOwnedBrowser({
      ownerTransport: input.ownerTransport === true,
      raw: directory,
      targetDirectory: input.targetDirectory,
      lease,
      lock: input.target.folders.lock,
      offline: true,
      headless: input.headless,
      onScreen
    })
    const journal =
      input.target.folders.records === undefined || input.target.prefix === undefined
        ? undefined
        : yield* Layer.build(RecordJournal.layer(input.target)).pipe(
            Effect.flatMap((services) => RecordJournal.pipe(Effect.provideContext(services))),
            Effect.scoped
          )
    yield* input.installGuard({ context, pace, journal })
    yield* Effect.tryPromise({
      try: () => context.setOffline(false),
      catch: () => "Could not enable the guarded browser."
    })
    return { context, pace, journal }
  })
  // Only the sign-in browser may open on the person's own screen, and only when they asked for it.
  yield* open({ onScreen: input.signInOnScreen ?? false }).pipe(
    Effect.flatMap(({ context }) => input.signIn({ context, pace })),
    Effect.scoped
  )
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const { context, journal } = yield* open({ onScreen: false })
      const landing = yield* input.inspect({ context, pace })
      const now = yield* DateTime.now
      const encoded = yield* SessionCheckFromJson.encodeEffect({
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
        yield* serveCleanup({
          target: input.target,
          clean: cleanupHttpRecords({ target: input.target, context, pace }).pipe(
            Effect.provideService(RecordJournal, journal)
          )
        })
      }
      const driver = input.driverEndpoint === true ? yield* startDriver(context).pipe(Effect.asSome) : O.none()
      const record = input.record({
        context,
        directory,
        pace,
        journal,
        driverEndpoint: O.map(driver, (live) => live.endpoint)
      })
      const result = yield* O.match(driver, {
        onNone: () => record,
        onSome: (live) =>
          Effect.raceFirst(
            record,
            live.refused.pipe(Effect.tapError((reason) => Effect.sync(() => input.onDriverRefusal?.(reason))))
          )
      })
      return { receipt, result }
    })
  )
}, Effect.scoped)

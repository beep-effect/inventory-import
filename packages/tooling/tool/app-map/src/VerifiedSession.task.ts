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
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { BrowserContext } from "playwright-core"

import { withStatics } from "@beep/schema/SchemaUtils"

import { openOwnedBrowser } from "./OwnedBrowser.task.ts"
import { makeRawFolder } from "./RawFolder.task.ts"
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

interface Landing {
  readonly signedIn: boolean
  /** The fixed surface label identified by the check, without URL parameters or account data. */
  readonly landingSurface: string
}

/**
 * Install the caller's request policy while offline on both launches. The first scope releases its
 * browser and lock before the second launch reuses the same private profile. The raw directory retains
 * the small verification receipt even when the signed-in state was lost.
 *
 * @category programs
 */
export const withVerifiedSession = Effect.fn("Map.withVerifiedSession")(function* <A, E, R>(input: {
  readonly target: Target
  readonly targetDirectory: string
  readonly headless: boolean
  readonly installGuard: (context: BrowserContext, pace: SessionPace) => Effect.Effect<void, E, R>
  readonly signIn: (context: BrowserContext, pace: SessionPace) => Effect.Effect<void, E, R>
  readonly inspect: (context: BrowserContext, pace: SessionPace) => Effect.Effect<Landing, E, R>
  readonly record: (context: BrowserContext, directory: string, pace: SessionPace) => Effect.Effect<A, E, R>
}): Effect.fn.Return<
  { readonly receipt: string; readonly result: A },
  E | string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | R
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const directory = yield* makeRawFolder({ raw: input.target.folders.raw, targetDirectory: input.targetDirectory })
  const pace = yield* makeSessionPace(input.target)
  const open = Effect.gen(function* () {
    const context = yield* openOwnedBrowser({
      raw: directory,
      targetDirectory: input.targetDirectory,
      lock: input.target.folders.lock,
      offline: true,
      headless: input.headless
    })
    yield* input.installGuard(context, pace)
    yield* Effect.tryPromise({
      try: () => context.setOffline(false),
      catch: () => "Could not enable the guarded browser."
    })
    return context
  })
  yield* open.pipe(
    Effect.flatMap((context) => input.signIn(context, pace)),
    Effect.scoped
  )
  return yield* Effect.scoped(
    Effect.gen(function* () {
      const context = yield* open
      const landing = yield* input.inspect(context, pace)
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
      const result = yield* input.record(context, directory, pace)
      return { receipt, result }
    })
  )
})

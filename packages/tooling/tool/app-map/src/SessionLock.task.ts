/**
 * Keep an exclusive target lease and enough process identity to recognize a browser left during shutdown.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { withStatics } from "@beep/schema/SchemaUtils"

import { CaptureFinalizerDefect } from "./Capture.errors.ts"
import { externalDirectory } from "./RawFolder.task.ts"
import { $I } from "./internal/identity.ts"

class ProcessIdentity extends S.Opaque<ProcessIdentity, { readonly brand: unique symbol }>()(
  S.Struct({
    pid: S.Int.check(S.isGreaterThan(0)).pipe(S.annotateKey({ description: "The process ID" })),
    startTicks: S.String.check(S.isPattern(/^\d+$/)).pipe(
      S.annotateKey({ description: "The process start time in clock ticks since boot, which tells a reused ID apart" })
    )
  }).pipe(
    $I.annotate("ProcessIdentity", { description: "One process, told apart from a later one that reuses its ID" })
  )
) {}
declare namespace ProcessIdentity {
  export interface Encoded {
    readonly pid: number
    readonly startTicks: string
  }
}
const LockReceiptFromJson = S.fromJsonString(
  S.Struct({ boot: S.NonEmptyString, owner: ProcessIdentity, browser: S.optionalKey(ProcessIdentity) })
).pipe(withStatics((codec) => ({ decodeEffect: S.decodeEffect(codec), encodeEffect: S.encodeEffect(codec) })))
type Failure = PlatformError.PlatformError | string
type Services = FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope

const processStart = Effect.fn("Map.processStart")(function* (
  pid: number
): Effect.fn.Return<string | undefined, Failure, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const stat = yield* fs.readFileString("/proc/" + pid + "/stat").pipe(
    Effect.catchReasons("PlatformError", {
      NotFound: () => Effect.undefined,
      // Linux procfs returns ESRCH on read when the process exits after open.
      Unknown: (reason, error) =>
        P.hasProperty(reason.cause, "code") && (reason.cause.code === "ESRCH" || reason.cause.code === "ENOENT")
          ? Effect.undefined
          : Effect.fail(error)
    })
  )
  if (stat === undefined) return undefined
  // The command name in parentheses may itself contain spaces and closing parentheses.
  const close = Str.lastIndexOf(stat, ")")
  if (O.isNone(close)) return yield* Effect.fail("Cannot identify session process.")
  const fields = Str.split(Str.slice(stat, close.value + 2), " ")
  const ticks = fields[19]
  if (ticks === undefined || !/^\d+$/.test(ticks)) return yield* Effect.fail("Cannot identify session process.")
  return fields[0] === "Z" || fields[0] === "X" ? undefined : ticks
})

const identify = Effect.fn("Map.identifyProcess")(function* (
  pid: number
): Effect.fn.Return<ProcessIdentity, Failure, FileSystem.FileSystem> {
  const startTicks = yield* processStart(pid)
  if (startTicks === undefined) return yield* Effect.fail("The session process exited during startup.")
  return ProcessIdentity.make({ pid, startTicks })
})

// A lock directory that group or others may access, or that another user owns.
const sharedDirectory = (info: { readonly mode: number; readonly uid: O.Option<number> }) =>
  (info.mode & 0o077) !== 0 || !O.contains(info.uid, Process.getuid?.() ?? -1)

// Refuse while the previous session's owner or browser, from this boot, may still be running.
const checkPreviousSession = Effect.fnUntraced(function* ({
  file,
  boot
}: {
  readonly file: string
  readonly boot: string
}): Effect.fn.Return<void, Failure, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const saved = yield* fs.readFileString(file)
  const previous = yield* LockReceiptFromJson.decodeEffect(saved).pipe(
    Effect.mapError(() => "Inspect the unreadable session lock receipt.")
  )
  if (previous.boot !== boot) return
  if ((yield* processStart(previous.owner.pid)) === previous.owner.startTicks)
    return yield* Effect.fail("The previous session owner is still running.")
  if (previous.browser === undefined)
    return yield* Effect.fail("Inspect the interrupted browser startup before clearing its lock receipt.")
  if ((yield* processStart(previous.browser.pid)) === previous.browser.startTicks)
    return yield* Effect.fail("The previous browser is still running.")
})

/** A kernel lease held across the owner's sequential browser launches.
 * @category models
 */
export interface SessionLease {
  readonly beforeLaunch: Effect.Effect<void, Failure, FileSystem.FileSystem | Scope.Scope>
  readonly registerBrowser: (pid: number) => Effect.Effect<void, Failure, FileSystem.FileSystem | Scope.Scope>
}

/**
 * Acquire the target's Linux kernel lock before starting Chrome. Register Chrome before permitting navigation.
 * An interrupted startup with no known browser identity requires inspection of the saved profile.
 *
 * @category programs
 */
export const sessionLock = Effect.fn("Map.sessionLock")(function* (input: {
  readonly lock: string
  readonly targetDirectory: string
}): Effect.fn.Return<SessionLease, Failure, Services> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const directory = yield* externalDirectory({ raw: input.lock, targetDirectory: input.targetDirectory })
  const info = yield* fs.stat(directory)
  if (sharedDirectory(info)) return yield* Effect.fail("Choose an owner-only session lock directory.")
  const holder = yield* spawner.spawn(
    ChildProcess.make("flock", ["--nonblock", "--no-fork", directory, "cat"], {
      stdin: Stream.concat(Stream.make("ready\n"), Stream.never).pipe(Stream.encodeText),
      stdout: "pipe",
      stderr: "ignore"
    })
  )
  const ready = yield* holder.stdout.pipe(
    Stream.decodeText(),
    Stream.splitLines,
    Stream.runHead,
    Effect.timeoutOrElse({ duration: "5 seconds", orElse: () => Effect.fail("Timed out acquiring the session lock.") })
  )
  if (!O.contains(ready, "ready"))
    return yield* Effect.fail("Another session holds this target lock or flock could not acquire it.")
  const file = paths.join(directory, "owner.json")
  const boot = yield* fs.readFileString("/proc/sys/kernel/random/boot_id").pipe(Effect.map(Str.trim))
  const owner = yield* identify(Process.pid)
  if (yield* fs.exists(file)) yield* checkPreviousSession({ file, boot })
  const save = Effect.fn("Map.saveSessionOwner")(function* (
    browser?: ProcessIdentity
  ): Effect.fn.Return<void, Failure, Scope.Scope> {
    const temp = yield* fs.makeTempFileScoped({ directory, prefix: "owner-" })
    const encoded = yield* LockReceiptFromJson.encodeEffect({
      boot,
      owner,
      ...(browser === undefined ? {} : { browser })
    }).pipe(Effect.mapError(() => "Invalid session process identity."))
    yield* fs.writeFileString(temp, encoded)
    yield* fs.rename(temp, file)
  })
  yield* save()
  let registered: ProcessIdentity | undefined
  // On a clean close Chrome has already exited. Preserve the receipt on an uncertain shutdown.
  const releaseReceipt = Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, FileSystem.FileSystem> {
    if (registered === undefined || (yield* processStart(registered.pid)) === registered.startTicks) return
    yield* fs.remove(file)
  })
  yield* Effect.addFinalizer(() =>
    releaseReceipt().pipe(
      Effect.catch(() =>
        Effect.die(CaptureFinalizerDefect.make({ message: "The session lock receipt could not be removed." }))
      )
    )
  )
  return {
    beforeLaunch: Effect.gen(function* () {
      if (registered === undefined) return
      if ((yield* processStart(registered.pid)) === registered.startTicks)
        return yield* Effect.fail("The previous browser is still running under this lease.")
      // An interruption during the next launch must leave an unknown browser, even though the old PID is dead.
      yield* save()
      registered = undefined
    }).pipe(Effect.uninterruptible),
    registerBrowser: Effect.fn("Map.registerSessionBrowser")(function* (
      pid: number
    ): Effect.fn.Return<void, Failure, FileSystem.FileSystem | Scope.Scope> {
      const browser = yield* identify(pid)
      yield* save(browser)
      registered = browser
    })
  }
})

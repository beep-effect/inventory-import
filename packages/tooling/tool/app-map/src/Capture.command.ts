/**
 * Sign in, verify the reopened session and record the target through its guards.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { examplesAt } from "@beep/cli-help/Mount"
import { withStatics } from "@beep/schema/SchemaUtils"

import { CaptureFinalizerDefect } from "./Capture.errors.ts"
import { installCaptureHttp } from "./CaptureHttp.task.ts"
import { captureSession } from "./CaptureSession.task.ts"
import { installCaptureSocket } from "./CaptureSocket.task.ts"
import { openOwnedBrowser } from "./OwnedBrowser.task.ts"
import { makeRawFolder } from "./RawFolder.task.ts"
import { installSocketGuard } from "./ReadGuard.task.ts"
import type { RecordJournalError } from "./RecordJournal.service.ts"
import { Target } from "./Target.schema.ts"

const { example } = examplesAt("bun run beep map")
const checkOwner = Command.make(
  "check-owner",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file"))
  },
  Effect.fn("Map.checkOwner")(function* ({
    target
  }): Effect.fn.Return<
    void,
    string | ReadonlyArray<string> | PlatformError.PlatformError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope | Stdio.Stdio
  > {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const stdio = yield* Stdio.Stdio
    const targetDirectory = paths.dirname(paths.resolve(target))
    const text = yield* fs.readFileString(target)
    const policy = yield* Target.FromJson.decodeEffect(text).pipe(Effect.mapError(() => "Invalid target file."))
    const raw = yield* Effect.acquireRelease(makeRawFolder({ raw: policy.folders.raw, targetDirectory }), (dir) =>
      fs
        .remove(dir, { recursive: true })
        .pipe(
          Effect.catch(() =>
            Effect.die(CaptureFinalizerDefect.make({ message: "The temporary browser folder could not be removed." }))
          )
        )
    )
    yield* openOwnedBrowser({ lock: policy.folders.lock, raw, targetDirectory, offline: true })
    yield* Console.log("Offline browser ready. Press Enter or close standard input to release the session.")
    yield* stdio.stdin.pipe(Stream.decodeText(), Stream.splitLines, Stream.runHead)
  })
).pipe(
  Command.withDescription(
    "Check exclusive ownership with an offline, temporary browser profile. A line or EOF closes it."
  ),
  example({
    words: "--target packages/tooling/tool/app-map/targets/inventory.json",
    does: "Holds the target lock while an offline browser is open"
  })
)

const CaptureReceiptFromJson = S.fromJsonString(
  S.Struct({
    sessionCheck: S.NonEmptyString,
    refusals: S.NonEmptyString,
    manifest: S.NonEmptyString
  })
).pipe(withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) })))

/** Record the verified browser session under the target owner.
 * @category programs
 */
export const captureCommand = Command.make(
  "capture",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file")),
    headless: Flag.Boolean("headless").pipe(
      Flag.withDescription(
        "Run a preconfigured fixture without a visible browser; without it, the browser opens only on the hidden X display APP_MAP_HIDDEN_DISPLAY names"
      ),
      Flag.withDefault(false)
    ),
    signInOnScreen: Flag.Boolean("sign-in-on-screen").pipe(
      Flag.withDescription(
        "Open the sign-in browser on your own screen so you can sign in yourself; the recording browser stays on the hidden display"
      ),
      Flag.withDefault(false)
    ),
    driverEndpoint: Flag.Boolean("driver-endpoint").pipe(
      Flag.withDescription(
        "Open a debugging port on 127.0.0.1 in the recording browser and print it as one JSON line once recording starts, so one driver acts inside the guarded browser. The port closes with the session."
      ),
      Flag.withDefault(false)
    ),
    resume: Flag.String("resume").pipe(
      Flag.withDescription(
        "Start from the browser profile an earlier run of this target left, named by its run folder (run-AbC123), and the session it holds"
      ),
      Flag.optional
    )
  },
  Effect.fn("Map.captureCommand")(function* ({
    target,
    headless,
    signInOnScreen,
    driverEndpoint,
    resume
  }): Effect.fn.Return<
    void,
    string | ReadonlyArray<string> | PlatformError.PlatformError | RecordJournalError | S.SchemaError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Stdio.Stdio
  > {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const stdio = yield* Stdio.Stdio
    const config = yield* fs.readFileString(target)
    const policy = yield* Target.FromJson.decodeEffect(config).pipe(Effect.mapError(() => "Invalid target file."))
    const run = yield* captureSession({
      target: policy,
      targetDirectory: paths.dirname(paths.resolve(target)),
      headless,
      signInOnScreen,
      driverEndpoint,
      resume: O.getOrUndefined(resume),
      // Sockets first: the page guard refuses a socket kind no route can hold, and capture's own socket route, the later
      // one, takes every WebSocket. Then the browser-wide hold, which installs only on a browser with no page yet.
      install: (input) =>
        installSocketGuard({
          context: input.context,
          onRefusal: (refused) => input.onRefusal({ key: "socket-upgrade", reason: refused.reason, url: refused.url })
        }).pipe(Effect.andThen(installCaptureSocket(input)), Effect.andThen(installCaptureHttp(input))),
      finish: () =>
        Console.error("Recording the verified session. Press Enter or close standard input to finish.").pipe(
          Effect.andThen(stdio.stdin.pipe(Stream.decodeText(), Stream.splitLines, Stream.runHead, Effect.asVoid))
        )
    })
    const [archive] = run.result.files
    if (archive === undefined) return yield* Effect.fail("The capture produced no archive")
    const receipt = yield* CaptureReceiptFromJson.encodeEffect({
      sessionCheck: run.receipt,
      refusals: paths.join(paths.dirname(run.receipt), "refusals.json"),
      manifest: paths.join(paths.dirname(archive.path), "manifest.json")
    })
    yield* Console.log(receipt)
  })
).pipe(
  Command.withDescription(
    "Verify the signed-in landing after restart and record the guarded browser until Enter or EOF"
  ),
  example({
    words: "--target <file>",
    does: "Starts a headed sign-in and records after the saved session passes its landing check"
  }),
  example({
    words: "--target <file> --driver-endpoint",
    does: "Records as above and prints where one driver attaches, such as playwright-cli attach --cdp=<cdpUrl>"
  }),
  example({ words: "check-owner --help", does: "Explains the offline session ownership check" }),
  Command.withSubcommands([checkOwner])
)

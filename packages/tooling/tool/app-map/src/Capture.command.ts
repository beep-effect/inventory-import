/**
 * Check session ownership with the same browser and target lock used by the capture fixtures.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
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

import { openOwnedBrowser } from "./OwnedBrowser.task.ts"
import { makeRawFolder } from "./RawFolder.task.ts"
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
    const policy = yield* S.decodeEffect(S.fromJsonString(Target))(text).pipe(
      Effect.mapError(() => "Invalid target file.")
    )
    const raw = yield* Effect.acquireRelease(makeRawFolder({ raw: policy.folders.raw, targetDirectory }), (dir) =>
      fs
        .remove(dir, { recursive: true })
        .pipe(Effect.ignore({ log: "Warn", message: "The temporary browser profile was not removed" }))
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

/** Commands for the owned capture session.
 * @category programs
 */
export const captureCommand = Command.make("capture").pipe(
  Command.withDescription("Own the mapping browser and its target lock"),
  example({ words: "check-owner --help", does: "Explains the offline session ownership check" }),
  Command.withSubcommands([checkOwner])
)

/**
 * The FFmpeg service over scripted `ffprobe` and `ffmpeg` executables and the real file system: ffprobe answers one
 * probe, and ffmpeg writes the outputs a real run would write before it answers with its progress or its samples.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import type * as CommandLine from "effect/process/CommandLine"

import type { SpawnScript } from "@beep/commands/ScriptedSpawner"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import { FFmpeg } from "@beep/ffmpeg/FFmpeg"

/** The JSON ffprobe prints for a two-second, 30 fps, 1920x1080 clip of sixty frames. */
export const ffprobeJson =
  '{"format":{"duration":"2.0"},"streams":[{"avg_frame_rate":"30/1","duration":"2.0","height":1080,"nb_frames":"60","width":1920}]}'

/** The `-progress pipe:1` blocks a two-frame extraction prints. */
export const progressText = "frame=1\nout_time_ms=500000\nspeed=1x\nprogress=continue\nframe=2\nprogress=end\n"

/** The metadata lines the signalstats filter prints for two frames. */
export const luminanceText =
  "frame:0    pts:0       pts_time:0\nlavfi.signalstats.YAVG=16.5\nframe:1    pts:512     pts_time:0.1\nlavfi.signalstats.YAVG=300\n"

/** An argument as the child receives it. */
const wordText = (word: CommandLine.Word): string => (Redacted.isRedacted(word) ? Redacted.value(word) : word)

/** A frame-pattern path with its `%0Nd` placeholder filled for one index. */
const patternPath = (pattern: { readonly text: string; readonly index: number }): string =>
  pipe(
    Str.match(/%0(\d+)d/)(pattern.text),
    O.flatMap((found) => A.get(found, 1)),
    O.match({
      onNone: () => pattern.text,
      onSome: (width) => Str.replace(/%0\d+d/, pipe(`${pattern.index}`, Str.padStart(Number(width), "0")))(pattern.text)
    })
  )

/** The paths a scripted ffmpeg writes for one command: two frames for a pattern, else its last argument. */
const outputsOf = (args: ReadonlyArray<string>): ReadonlyArray<string> =>
  pipe(
    A.last(args),
    O.filter(() => !A.contains(args, "-show_entries") && !A.some(args, Str.includes("signalstats"))),
    O.match({
      onNone: (): ReadonlyArray<string> => [],
      onSome: (target): ReadonlyArray<string> =>
        Str.includes("%0")(target)
          ? [patternPath({ text: target, index: 0 }), patternPath({ text: target, index: 1 })]
          : [target]
    })
  )

/** What the scripted tools print, each with the exit code a fixture chose. */
const scriptFor =
  (exit: number): SpawnScript =>
  (spawn) => {
    if (spawn.command === "ffprobe") return { exit: 0, stdout: ffprobeJson }
    if (A.some(spawn.args, Str.includes("signalstats"))) return { exit, stdout: luminanceText }
    if (A.contains(spawn.args, "-progress")) return { exit, stdout: progressText, stderr: "ffmpeg stderr" }
    return { exit, stderr: "ffmpeg stderr" }
  }

/** A spawner that writes the outputs a successful ffmpeg run would write, then answers through the scripted one. */
const makeWritingSpawner = Effect.fnUntraced(function* (
  exit: number
): Effect.fn.Return<
  ChildProcessSpawner.ChildProcessSpawner["Service"],
  never,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const scripted = yield* ChildProcessSpawner.ChildProcessSpawner
  return ChildProcessSpawner.make((command) => {
    const outputs =
      ChildProcess.isStandardCommand(command) && command.command === "ffmpeg" && exit === 0
        ? outputsOf(A.map(command.args, wordText))
        : []
    return Effect.forEach(outputs, (output) => Effect.orDie(fs.writeFileString(output, "staged bytes")), {
      concurrency: 1,
      discard: true
    }).pipe(Effect.andThen(scripted.spawn(command)))
  })
})

/**
 * The service over scripted tools whose ffmpeg exits with the given code, the real file system and paths, and the
 * scripted spawner, whose `spawns` lists the runs made so far.
 */
export const fixtureOf = (
  exit: number
): {
  readonly layer: Layer.Layer<FFmpeg | FileSystem.FileSystem | Path.Path>
  readonly scripted: ScriptedSpawner
} => {
  const scripted = ScriptedSpawner.make(scriptFor(exit))
  const spawner = Layer.effect(ChildProcessSpawner.ChildProcessSpawner, makeWritingSpawner(exit)).pipe(
    Layer.provide(scripted.layer),
    Layer.provide(NodeServices.layer)
  )
  const layer = FFmpeg.makeLayer().pipe(Layer.provide(spawner), Layer.provideMerge(NodeServices.layer))
  return { layer, scripted }
}

/** A file of the given name in a fresh scoped directory, with the directory. */
export const seedVideo = Effect.fnUntraced(function* (
  name: string
): Effect.fn.Return<
  { readonly videoPath: string; readonly tmpDir: string },
  never,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const tmpDir = yield* Effect.orDie(fs.makeTempDirectoryScoped())
  const videoPath = path.join(tmpDir, name)
  yield* Effect.orDie(fs.writeFileString(videoPath, "video"))
  return { videoPath, tmpDir }
})

/**
 * The FFmpeg service over scripted `ffprobe` and `ffmpeg` executables and the real file system: ffprobe answers one
 * probe, and ffmpeg writes the outputs a real run would write before it answers with its progress or its samples. A
 * fixture can script failed exits, other probe or sampling output, a run that writes nothing, and renames the service
 * is refused.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import type * as CommandLine from "effect/process/CommandLine"

import type { SpawnRecord, SpawnScript } from "@beep/commands/ScriptedSpawner"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import { FFmpeg } from "@beep/ffmpeg/FFmpeg"

/** The JSON ffprobe prints for a two-second, 30 fps, 1920x1080 clip of sixty frames whose video starts at 0.023 s. */
export const ffprobeJson =
  '{"format":{"duration":"2.0","start_time":"0.000000"},"streams":[{"avg_frame_rate":"30/1","duration":"2.0","height":1080,"nb_frames":"60","r_frame_rate":"30/1","start_time":"0.023","width":1920}]}'

/** The `-progress pipe:1` blocks a two-frame extraction prints. */
export const progressText = "frame=1\nout_time_ms=500000\nspeed=1x\nprogress=continue\nframe=2\nprogress=end\n"

/** The metadata lines the signalstats filter prints for two frames. */
export const luminanceText =
  "frame:0    pts:0       pts_time:0\nlavfi.signalstats.YAVG=16.5\nframe:1    pts:512     pts_time:0.1\nlavfi.signalstats.YAVG=300\n"

/** The bytes the scripted ffmpeg writes into every output it produces. */
export const stagedBytes = "staged bytes"

/** How the scripted tools and the service's file system behave in one fixture. */
export interface FakeTools {
  /** The exit code of every ffmpeg run past the clean ones. */
  readonly ffmpegExit: number
  /** How many ffmpeg runs exit cleanly first; a failing run then waits until a clean run has staged its output. */
  readonly cleanRuns: number
  /** The exit code of every ffprobe run. */
  readonly ffprobeExit: number
  /** What ffprobe prints. */
  readonly ffprobeStdout: string
  /** What the signalstats sampling run prints. */
  readonly luminanceStdout: string
  /** Whether a clean ffmpeg run writes its outputs. */
  readonly writesOutput: boolean
  /** The file name a rename into which the service is refused. */
  readonly refusedRename: O.Option<string>
  /** Whether the service is refused moving a parked manifest back. */
  readonly refusesManifestRestore: boolean
}

/** Tools that answer every run as a healthy installation would. */
export const healthyTools: FakeTools = {
  ffmpegExit: 0,
  cleanRuns: 0,
  ffprobeExit: 0,
  ffprobeStdout: ffprobeJson,
  luminanceStdout: luminanceText,
  writesOutput: true,
  refusedRename: O.none(),
  refusesManifestRestore: false
}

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

/** What the scripted tools print, each with the exit code the fixture chose for that run. */
const scriptFor = (tools: FakeTools): SpawnScript => {
  const ffmpegRuns = MutableRef.make(0)
  return (spawn) => {
    if (spawn.command === "ffprobe")
      return { exit: tools.ffprobeExit, stdout: tools.ffprobeStdout, stderr: "ffprobe stderr" }
    const exit = MutableRef.incrementAndGet(ffmpegRuns) <= tools.cleanRuns ? 0 : tools.ffmpegExit
    if (A.some(spawn.args, Str.includes("signalstats"))) return { exit, stdout: tools.luminanceStdout }
    if (A.contains(spawn.args, "-progress")) return { exit, stdout: progressText, stderr: "ffmpeg stderr" }
    return { exit, stderr: "ffmpeg stderr" }
  }
}

/** The outputs the fake writes for a finished run: those of a clean ffmpeg run, when the tools write output. */
const outputsWritten = (run: {
  readonly tools: FakeTools
  readonly clean: boolean
  readonly command: ChildProcess.Command
}): ReadonlyArray<string> =>
  run.tools.writesOutput && run.clean && ChildProcess.isStandardCommand(run.command) && run.command.command === "ffmpeg"
    ? outputsOf(A.map(run.command.args, wordText))
    : []

/**
 * A spawner that runs the scripted one and, for a clean ffmpeg run, writes the outputs a real run would write. With
 * clean runs scripted, a failing run waits until a clean run has staged its output.
 */
const makeWritingSpawner = Effect.fnUntraced(function* (
  tools: FakeTools
): Effect.fn.Return<
  ChildProcessSpawner.ChildProcessSpawner["Service"],
  never,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem
> {
  const fs = yield* FileSystem.FileSystem
  const scripted = yield* ChildProcessSpawner.ChildProcessSpawner
  const staged = yield* Deferred.make<void>()
  return ChildProcessSpawner.make(
    Effect.fnUntraced(function* (
      command: ChildProcess.Command
    ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError.PlatformError, Scope.Scope> {
      const handle = yield* scripted.spawn(command)
      const exit = yield* handle.exitCode
      const outputs = outputsWritten({ tools, clean: exit === 0, command })
      yield* Effect.forEach(outputs, (output) => Effect.orDie(fs.writeFileString(output, stagedBytes)), {
        concurrency: 1,
        discard: true
      })
      if (A.isReadonlyArrayNonEmpty(outputs)) yield* Deferred.succeed(staged, undefined)
      if (exit !== 0 && tools.cleanRuns > 0) yield* Deferred.await(staged)
      return handle
    })
  )
})

/** The real file system, except for the renames the fixture refuses. */
const makeRefusingFileSystem = Effect.fnUntraced(function* (
  tools: FakeTools
): Effect.fn.Return<FileSystem.FileSystem, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const refused = (move: { readonly from: string; readonly to: string }): boolean =>
    O.exists(tools.refusedRename, (name) => name === path.basename(move.to)) ||
    (tools.refusesManifestRestore && path.basename(move.from) === "previous-manifest.json")
  const rename: FileSystem.FileSystem["rename"] = (from, to) =>
    refused({ from, to })
      ? Effect.fail(
          PlatformError.badArgument({ module: "FileSystem", method: "rename", description: `refused rename to ${to}` })
        )
      : fs.rename(from, to)
  return FileSystem.FileSystem.of({ ...fs, rename })
})

/**
 * The service over scripted tools that behave as the given ones do, the real file system and paths, and the scripted
 * spawner, whose `spawns` lists the runs made so far.
 */
export const fixtureWith = (
  tools: FakeTools
): {
  readonly layer: Layer.Layer<FFmpeg | FileSystem.FileSystem | Path.Path>
  readonly scripted: ScriptedSpawner
} => {
  const scripted = ScriptedSpawner.make(scriptFor(tools))
  const spawner = Layer.effect(ChildProcessSpawner.ChildProcessSpawner, makeWritingSpawner(tools)).pipe(
    Layer.provide(scripted.layer),
    Layer.provide(NodeServices.layer)
  )
  const files = Layer.effect(FileSystem.FileSystem, makeRefusingFileSystem(tools))
  const layer = FFmpeg.makeLayer().pipe(
    Layer.provide(spawner),
    Layer.provide(files),
    Layer.provideMerge(NodeServices.layer)
  )
  return { layer, scripted }
}

/** The service over healthy scripted tools whose ffmpeg exits with the given code. */
export const fixtureOf = (exit: number): ReturnType<typeof fixtureWith> =>
  fixtureWith({ ...healthyTools, ffmpegExit: exit })

/** The runs a scripted spawner made after its first `from` runs. */
export const spawnsAfter = (spawned: {
  readonly scripted: ScriptedSpawner
  readonly from: number
}): ReadonlyArray<SpawnRecord> => A.drop(spawned.scripted.spawns, spawned.from)

/** The executables a scripted spawner ran after its first `from` runs. */
export const commandsAfter = (spawned: {
  readonly scripted: ScriptedSpawner
  readonly from: number
}): ReadonlyArray<string> => A.map(spawnsAfter(spawned), (spawn) => spawn.command)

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

/** The names in a directory, in alphabetical order. */
export const namesIn = Effect.fnUntraced(function* (
  directory: string
): Effect.fn.Return<ReadonlyArray<string>, never, FileSystem.FileSystem> {
  const fs = yield* FileSystem.FileSystem
  const names = yield* Effect.orDie(fs.readDirectory(directory))
  return A.sort(names, Str.Order)
})

/** Whether a directory still holds a staging directory the service made. */
export const holdsStaging = (directory: string): Effect.Effect<boolean, never, FileSystem.FileSystem> =>
  namesIn(directory).pipe(Effect.map(A.some(Str.startsWith(".beep-ffmpeg-"))))

/**
 * The ffmpeg `map clip` cuts a GIF with: the system's own binary, run once per clip with no input on standard input.
 * It never downloads one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ClipError } from "./Clip.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * One run of ffmpeg
 *
 * @category services
 */
export interface FfmpegShape {
  /** Run ffmpeg with these arguments; fails with its error output's first line when it exits other than 0. */
  readonly run: (args: ReadonlyArray<string>) => Effect.Effect<void, ClipError>
}

/**
 * The ffmpeg of `map clip`
 *
 * **Details**
 *
 * The live layer runs `/usr/bin/ffmpeg`, the system's own.
 *
 * @category services
 */
export class Ffmpeg extends Context.Service<Ffmpeg, FfmpegShape>()($I.id("Ffmpeg")) {
  /** Run the system's ffmpeg. */
  static readonly layer: Layer.Layer<Ffmpeg, never, ChildProcessSpawner.ChildProcessSpawner> = Layer.effect(
    Ffmpeg,
    Effect.gen(function* () {
      const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
      const once = Effect.fn("Ffmpeg.once")(function* (
        args: ReadonlyArray<string>
      ): Effect.fn.Return<void, PlatformError.PlatformError | ClipError, Scope.Scope> {
        const child = yield* spawner.spawn(
          ChildProcess.make("/usr/bin/ffmpeg", args, { stdin: "ignore", stdout: "ignore" })
        )
        const errors = yield* child.stderr.pipe(Stream.decodeText(), Stream.mkString)
        const code = yield* child.exitCode
        if (code !== 0)
          return yield* ClipError.make({
            message: `ffmpeg exited with ${code}: ${A.headNonEmpty(Str.split("\n")(errors))}`
          })
      }, Effect.scoped)
      const run: FfmpegShape["run"] = (args) =>
        once(args).pipe(
          Effect.catchTag("PlatformError", () =>
            Effect.fail(ClipError.make({ message: "ffmpeg could not be started" }))
          )
        )
      return Ffmpeg.of({ run })
    })
  )
}

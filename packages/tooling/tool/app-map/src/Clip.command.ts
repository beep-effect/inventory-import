/**
 * `map clip`: cut one stretch of a raw video of an interaction to a GIF beside it, outside every repository, and print
 * its path and hash.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examplesAt } from "@beep/cli-help/Mount"

import { ClipError, ClipRequest } from "./Clip.schema.ts"
import { cutClip } from "./Clip.task.ts"
import { Ffmpeg } from "./Ffmpeg.service.ts"
import { CaptureManifest, Target } from "./Target.schema.ts"

const { example } = examplesAt("bun run beep map")

/** Cut a clip of a raw video to a GIF with the system's ffmpeg.
 * @category programs
 */
export const clipCommand = Command.make(
  "clip",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file")),
    video: Flag.String("video").pipe(
      Flag.withDescription("The raw video of an interaction, inside the target's raw folder")
    ),
    from: Flag.Finite("from").pipe(Flag.withDescription("Where the clip starts, in seconds")),
    to: Flag.Finite("to").pipe(Flag.withDescription("Where the clip ends, in seconds")),
    fps: Flag.Int("fps").pipe(Flag.withDescription("Frames a second in the GIF, 1 to 30"), Flag.withDefault(10)),
    width: Flag.Int("width").pipe(
      Flag.withDescription("The GIF's width in pixels, 64 to 1920; the height keeps the proportions"),
      Flag.withDefault(800)
    )
  },
  Effect.fn("Map.clipCommand")(function* ({
    target,
    video,
    from,
    to,
    fps,
    width
  }): Effect.fn.Return<void, ClipError | S.SchemaError, Ffmpeg | FileSystem.FileSystem | Path.Path> {
    const fs = yield* FileSystem.FileSystem
    const paths = yield* Path.Path
    const policy = yield* fs.readFileString(target).pipe(
      Effect.flatMap(S.decodeEffect(S.fromJsonString(Target))),
      Effect.mapError(() => ClipError.make({ message: "Invalid target file" }))
    )
    const request = yield* S.decodeEffect(ClipRequest)({ video, from, to, fps, width }).pipe(
      Effect.mapError(() =>
        ClipError.make({ message: "A clip needs --to after --from, 1 to 30 fps and a width of 64 to 1920" })
      )
    )
    const manifest = yield* cutClip({ target: policy, targetDirectory: paths.dirname(paths.resolve(target)), request })
    const printed = yield* S.encodeEffect(S.fromJsonString(CaptureManifest))(manifest)
    yield* Console.log(printed)
  })
).pipe(
  Command.withDescription(
    "Cut one stretch of a raw video of an interaction to a GIF with the system's ffmpeg. The video must be inside the target's raw folder; the GIF is written beside it, never over a file already there, and its path and hash are printed as a capture manifest."
  ),
  example({
    words: "--target <file> --video <raw folder>/walk.webm --from 1.5 --to 4",
    does: "Writes walk-1_5s-4s.gif beside the video and prints its path and hash"
  }),
  Command.provide(Ffmpeg.layer)
)

/**
 * The pure part of `map clip`: the GIF's name beside its video and the arguments ffmpeg is given.
 *
 * @packageDocumentation
 */

import * as Str from "effect/String"

import type { ClipRequest } from "./Clip.schema.ts"

const stamp = (value: number): string => Str.replace(".", "_")(String(value))

/**
 * The GIF's file name: the video's stem, then where the clip starts and ends
 *
 * **Details**
 *
 * `walk.webm` cut from 1.5 to 4 seconds is `walk-1_5s-4s.gif`.
 *
 * @category formatting
 */
export const clipName = (request: Pick<ClipRequest, "video" | "from" | "to">): string => {
  const base = Str.replace(/^.*\//, "")(request.video)
  const stem = Str.replace(/\.[^.]+$/, "")(base)
  return `${stem}-${stamp(request.from)}s-${stamp(request.to)}s.gif`
}

/**
 * The arguments ffmpeg is given to cut one clip to a GIF
 *
 * **Details**
 *
 * The stretch is read from `from` to `to`, sampled at the request's frame rate, scaled to its width, and given a
 * palette made from its own frames. `-n` refuses to write over a file that is already there, so a clip is never
 * replaced; `-loglevel error` keeps ffmpeg's banner and progress off the output.
 *
 * @category converting
 */
export const gifArguments = (input: {
  readonly request: ClipRequest
  readonly output: string
}): ReadonlyArray<string> => [
  "-hide_banner",
  "-loglevel",
  "error",
  "-nostdin",
  "-n",
  "-ss",
  String(input.request.from),
  "-to",
  String(input.request.to),
  "-i",
  input.request.video,
  "-vf",
  `fps=${input.request.fps},scale=${input.request.width}:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse`,
  "-loop",
  "0",
  input.output
]

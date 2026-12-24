/**
 * What `map clip` is asked for: one stretch of a raw video of an interaction, cut to a GIF beside it in the target's
 * raw folder.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as CliError from "effect/cli/CliError"

import { $I } from "./internal/identity.ts"

const text = S.NonEmptyString
const seconds = S.Finite.check(S.isGreaterThanOrEqualTo(0))

/**
 * One stretch of a raw video to cut to a GIF
 *
 * @see {@link ClipRequest.Encoded} for fields such as `video` and `from`
 * @category models
 */
export class ClipRequest extends S.Opaque<ClipRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    video: text.pipe(S.annotateKey({ description: "The raw video, inside the target's raw folder" })),
    from: seconds.pipe(S.annotateKey({ description: "Where the clip starts, in seconds from the video's start" })),
    to: seconds.pipe(S.annotateKey({ description: "Where the clip ends, in seconds from the video's start" })),
    fps: S.Int.check(S.isBetween({ minimum: 1, maximum: 30 })).pipe(
      S.annotateKey({ description: "Frames a second in the GIF" })
    ),
    width: S.Int.check(S.isBetween({ minimum: 64, maximum: 1920 })).pipe(
      S.annotateKey({ description: "The GIF's width in pixels; the height keeps the video's proportions" })
    )
  }).pipe(
    S.check(
      S.makeFilter((request: { readonly from: number; readonly to: number }) => request.to > request.from, {
        title: "Clip order",
        description: "A clip ends after it starts."
      })
    ),
    $I.annotate("ClipRequest", { description: "One stretch of a raw video to cut to a GIF" })
  )
) {}
export declare namespace ClipRequest {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ClipRequest} for the schema that checks input fields such as `video` and `from`
   * @category models
   */
  export interface Encoded {
    readonly video: string
    readonly from: number
    readonly to: number
    readonly fps: number
    readonly width: number
  }
}

/**
 * `map clip` could not cut the clip or keep it beside its video
 *
 * @see {@link ClipError.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class ClipError extends S.TaggedError<ClipError, { readonly brand: unique symbol }>($I.id("ClipError"))(
  "ClipError",
  { message: text.pipe(S.annotateKey({ description: "What failed, without the video's content" })) },
  { description: "`map clip` could not cut the clip or keep it beside its video" }
) {
  /** The diagnostic rendered by the CLI on standard error. */
  override get [CliError.userMessage](): string {
    return this.message
  }
}
export declare namespace ClipError {
  /**
   * Fields carried by the encoded representation.
   *
   * @see {@link ClipError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ClipError"
    readonly message: string
  }
}

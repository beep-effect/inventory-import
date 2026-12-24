/**
 * The defects a capture names where its finalizers cannot hand a failure on.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * A finalizer could not settle a file the capture owns
 *
 * **Details**
 *
 * A finalizer has no failure channel, so a temporary folder left behind, a refusal receipt not written or a lock
 * receipt not removed ends the run as this defect, said in words, rather than an unnamed one.
 *
 * @see {@link CaptureFinalizerDefect.Encoded} for the `_tag` and `message` fields
 * @category errors
 */
export class CaptureFinalizerDefect extends S.TaggedError<CaptureFinalizerDefect, { readonly brand: unique symbol }>(
  $I.id("CaptureFinalizerDefect")
)(
  "CaptureFinalizerDefect",
  { message: S.NonEmptyString.pipe(S.annotateKey({ description: "What the finalizer could not do, in words" })) },
  { description: "A finalizer could not settle a file the capture owns" }
) {}

export declare namespace CaptureFinalizerDefect {
  /**
   * The tag and diagnostic message of `CaptureFinalizerDefect` on the wire.
   *
   * @see {@link CaptureFinalizerDefect} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CaptureFinalizerDefect"
    readonly message: string
  }
}

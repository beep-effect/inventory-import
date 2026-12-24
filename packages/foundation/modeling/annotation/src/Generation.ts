/**
 * Generation: one activity's generation of one annotation content.
 *
 * **Details**
 *
 * An annotation document keys attribution by content id and holds one
 * {@link Generation} per activity. Its `run` is the {@link RunEntityId} of the
 * (content, activity) pair, and its `at` is the time the producer stated: a
 * native run always states one, a third-party annotation may not.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import type * as Digest from "effect/crypto/Digest"

import type { PreimageMintError } from "@beep/jsonc/Mint"
import { ActivityId } from "@beep/schema/ContentHash"
import { absentAsNone } from "@beep/schema/Wire"

import { AnnotationId, GenerationPreimage, RunEntityId } from "./AnnotationId.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * A prov:Generation of a run-specific annotation entity by one activity.
 *
 * **Details**
 *
 * Encoded `{ run, content, activity, at? }`, `at` in epoch milliseconds and
 * absent when the producer stated no time.
 *
 * **Example** (Decode a generation without a stated time)
 *
 * ```ts
 * import { Generation } from "@beep/annotation/Generation"
 * import * as O from "effect/Option"
 * import * as Result from "effect/Result"
 *
 * const generation = Generation.decodeResult({
 *   run: "sha256:e1303854ed5d9fddcba55d0d0ae4e4dd5d9ca20c4e4738e0ba643f5696575acd",
 *   content: "sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9",
 *   activity: "sha256:2a2b259a63e6402ee336c2e1d4f1023b98bee9880bfa586fface844bca277388",
 * })
 * generation.pipe(Result.getOrThrow).at.pipe(O.isNone) // => true
 * ```
 *
 * @see {@link Generation.Encoded} for fields such as `run` and `content`
 * @category models
 */
export class Generation extends S.Opaque<Generation, { readonly brand: unique symbol }>()(
  S.Struct({
    run: RunEntityId.annotateKey({ description: "The run entity: the hash of (content, activity)." }),
    content: AnnotationId.annotateKey({ description: "The annotation content the activity generated." }),
    activity: ActivityId.annotateKey({ description: "The activity that generated it." }),
    at: absentAsNone(S.DateTimeUtcFromMillis, {
      description: "The stated generation time, canonical per (content, activity); absent when none was stated."
    })
  }).pipe(
    $I.annotate("Generation", {
      description: "A prov:Generation of a run-specific annotation entity by one activity."
    })
  )
) {
  /**
   * Decode the generation record and report invalid fields.
   *
   * @category decoding
   */
  static readonly decodeResult = S.decodeResult(Generation)
}

export declare namespace Generation {
  /**
   * Encoded generation record with the optional timestamp in epoch milliseconds.
   *
   * @see {@link Generation} for the schema that checks fields such as `run` and `content`
   * @category models
   */
  export interface Encoded {
    readonly run: RunEntityId.Encoded
    readonly content: AnnotationId.Encoded
    readonly activity: `sha256:${string}`
    readonly at?: number
  }
}

/**
 * Mint the run-entity id of one (annotation content, activity) pair under
 * `generation/v1`.
 *
 * **Details**
 *
 * Requires core's `Digest.Digest` service. `GenerationPreimage.mintResult`
 * is the synchronous twin.
 *
 * @category constructors
 */
export const mintRunEntityId: {
  /**
   * Data-last: choose one activity for a series of annotations.
   *
   * **Example** (Reuse a generating activity)
   *
   * ```ts
   * import { mintRunEntityId } from "@beep/annotation/Generation"
   * import { AnnotationId } from "@beep/annotation/AnnotationId"
   * import { ActivityId } from "@beep/schema/ContentHash"
   * import * as Effect from "effect/Effect"
   *
   * const forActivity = mintRunEntityId(
   *   ActivityId.make("sha256:2a2b259a63e6402ee336c2e1d4f1023b98bee9880bfa586fface844bca277388")
   * )
   * const content = AnnotationId.make("sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9")
   * Effect.isEffect(forActivity(content)) // => true
   * ```
   */
  (activity: ActivityId): (content: AnnotationId) => Effect.Effect<RunEntityId, PreimageMintError, Digest.Digest>
  /**
   * Data-first: supply the annotation and generating activity together.
   *
   * **Example** (Construct the effect that mints the generation identifier)
   *
   * ```ts
   * import { mintRunEntityId } from "@beep/annotation/Generation"
   * import { AnnotationId } from "@beep/annotation/AnnotationId"
   * import { ActivityId } from "@beep/schema/ContentHash"
   * import * as Effect from "effect/Effect"
   *
   * const run = mintRunEntityId(
   *   AnnotationId.make("sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9"),
   *   ActivityId.make("sha256:2a2b259a63e6402ee336c2e1d4f1023b98bee9880bfa586fface844bca277388")
   * )
   * Effect.isEffect(run) // => true
   * ```
   */
  (content: AnnotationId, activity: ActivityId): Effect.Effect<RunEntityId, PreimageMintError, Digest.Digest>
} = dual(
  2,
  Effect.fn("Generation.mintRun")(function* (
    content: AnnotationId,
    activity: ActivityId
  ): Effect.fn.Return<RunEntityId, PreimageMintError, Digest.Digest> {
    const hash = yield* GenerationPreimage.mint([content, activity])
    return RunEntityId.make(hash)
  })
)

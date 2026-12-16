/**
 * A published answer or the reason no claim is available.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"
import { BlockerState } from "./BlockerState.value.ts"
import { Correction } from "./Correction.value.ts"
import { Pointer } from "./Pointer.value.ts"
import { Reason } from "./Reason.value.ts"

/**
 * A published answer or the reason no claim is available.
 *
 * @see {@link WorkItemAnswer.Encoded} for the fields each answer tag requires.
 * @category models
 */
export const WorkItemAnswer = S.TaggedUnion({
  Answered: {
    state: BlockerState.annotateKey({ description: "Applicable claim." }),
    reason: Reason.annotateKey({ description: "Dependency at that time." }),
    validFrom: S.DateTimeUtcFromString.annotateKey({ description: "When the claim took effect." }),
    recordedAt: S.DateTimeUtcFromString.annotateKey({ description: "When the claim was recorded." }),
    correction: Correction.annotateKey({ description: "How the publication revised history." }).pipe(
      S.OptionFromOptionalKey
    ),
    pointers: S.NonEmptyArray(Pointer.annotateKey({ description: "One Pointer." })).annotateKey({
      description: "Locations supporting this answer."
    }),
    sentence: S.NonEmptyString.annotateKey({ description: "Published summary." })
  },
  NotKnown: { sentence: S.NonEmptyString.annotateKey({ description: "Explanation for missing history." }) },
  Withdrawn: { sentence: S.NonEmptyString.annotateKey({ description: "Notice of final withdrawal." }) }
}).pipe($I.annotate("WorkItemAnswer", { description: "A published answer or the reason no claim is available." }))
export type WorkItemAnswer = typeof WorkItemAnswer.Type
export declare namespace WorkItemAnswer {
  /**
   * The Answered case of WorkItemAnswer.
   *
   * @category models
   */
  export type Answered = Extract<WorkItemAnswer, { readonly _tag: "Answered" }>
  /**
   * Encoded fields for Answered.
   *
   * @category models
   */
  export namespace Answered {
    /**
     * The Answered case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Answered"

      readonly state: BlockerState.Encoded
      readonly reason: Reason.Encoded
      readonly validFrom: string
      readonly recordedAt: string
      readonly correction?: Correction.Encoded
      readonly pointers: readonly [Pointer.Encoded, ...ReadonlyArray<Pointer.Encoded>]
      readonly sentence: string
    }
  }
  /**
   * The NotKnown case of WorkItemAnswer.
   *
   * @category models
   */
  export type NotKnown = Extract<WorkItemAnswer, { readonly _tag: "NotKnown" }>
  /**
   * Encoded fields for NotKnown.
   *
   * @category models
   */
  export namespace NotKnown {
    /**
     * The NotKnown case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotKnown"

      readonly sentence: string
    }
  }
  /**
   * The Withdrawn case of WorkItemAnswer.
   *
   * @category models
   */
  export type Withdrawn = Extract<WorkItemAnswer, { readonly _tag: "Withdrawn" }>
  /**
   * Encoded fields for Withdrawn.
   *
   * @category models
   */
  export namespace Withdrawn {
    /**
     * The Withdrawn case on the wire.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Withdrawn"

      readonly sentence: string
    }
  }
  /**
   * The encoded form of WorkItemAnswer.
   *
   * @see {@link WorkItemAnswer} for selecting the answer fields by publication outcome.
   * @category models
   */
  export type Encoded = Answered.Encoded | NotKnown.Encoded | Withdrawn.Encoded
}

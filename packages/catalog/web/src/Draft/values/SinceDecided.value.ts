/**
 * What is known of a review that may have moved under an unsaved decision.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * What became of the review since an unsaved decision was made
 *
 * **Details**
 *
 * The decision can be saved as it was only where nothing moved, which a check that is still running or could not be read
 * does not say.
 *
 * @see {@link SinceDecided.Encoded} for the cases tagged `Unmoved` and `Moved` among others
 * @category models
 */
export const SinceDecided = S.TaggedUnion({
  Unmoved: {},
  Moved: {
    rows: S.Array(S.String).annotateKey({
      description: "The decision's rows that changed, none when the change was not on one of them or cannot be told"
    })
  },
  Checking: {},
  Unread: {}
}).pipe($I.annotate("SinceDecided", { description: "What became of the review since an unsaved decision was made" }))
export type SinceDecided = typeof SinceDecided.Type
export declare namespace SinceDecided {
  /**
   * What became of the review, before decoding.
   *
   * @see {@link SinceDecided} for the schema that checks the cases tagged `Unmoved` and `Moved` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Unmoved" }
    | { readonly _tag: "Moved"; readonly rows: ReadonlyArray<string> }
    | { readonly _tag: "Checking" }
    | { readonly _tag: "Unread" }
}

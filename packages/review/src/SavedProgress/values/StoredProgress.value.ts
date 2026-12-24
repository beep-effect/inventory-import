/**
 * Saved progress as this browser holds it: version 2, or a version 1 record from before the review's decisions left
 * the browser, read as version 2. Whatever is read is version 2, and whatever is written is version 2.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { SavedProgress } from "./SavedProgress.value.ts"
import { SavedProgressFromV1 } from "./SavedProgressFromV1.value.ts"

/**
 * Saved progress as stored, either version, read as version 2
 *
 * **Details**
 *
 * Version 2 is tried first and is the one written; a version 1 record is read with its decisions left out.
 *
 * @see {@link StoredProgress.Encoded} for the input alternatives `SavedProgress.Encoded` and `SavedProgressFromV1.Encoded`
 * @category models
 */
export const StoredProgress = S.Union([SavedProgress, SavedProgressFromV1]).pipe(
  $I.annotate("StoredProgress", { description: "Saved progress as stored, either version, read as version 2" })
)

export type StoredProgress = typeof StoredProgress.Type

export declare namespace StoredProgress {
  /**
   * Saved progress as stored: version 2, or version 1 with the decisions in it.
   *
   * @see {@link StoredProgress} for the schema that distinguishes the cases `SavedProgress.Encoded` and `SavedProgressFromV1.Encoded`
   * @category models
   */
  export type Encoded = SavedProgress.Encoded | SavedProgressFromV1.Encoded
}

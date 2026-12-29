/**
 * Names one build of the copied inventory. A rebuilt copy has a new one.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { Uuid } from "../../values/Uuid.value.ts"

/**
 * One build of an organization's copied inventory
 *
 * **Details**
 *
 * Rows of two builds are never mixed. A reader that meets a new generation keeps its last verified copy until the
 * new one is complete.
 *
 * @see {@link ComparisonGenerationId.Encoded} for the generation id supplied as a string
 * @category models
 */
export const ComparisonGenerationId = Uuid.pipe(
  S.brand("ComparisonGenerationId"),
  $I.annotate("ComparisonGenerationId", { description: "One build of an organization's copied inventory" })
)
export type ComparisonGenerationId = typeof ComparisonGenerationId.Type
export declare namespace ComparisonGenerationId {
  /**
   * The generation id as plain text.
   *
   * @see {@link ComparisonGenerationId} for the schema that checks the generation id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A row's decision as the review's model holds it: text it carries and never reads inside.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"
import { flagsVocabulary } from "../internal/pascalReviewText.ts"

/**
 * A row's decision as text: the flags the contract's RowDecision is stored as
 *
 * **Details**
 *
 * A row's decision as text: the flags the `importDecision` table holds today, read through the contract's
 * `RowDecision` by the screen and by the server's `review`. Bounded as the contract bounds what a person may type into
 * one row's fifteen fields. No rule reads inside it.
 *
 * @see {@link Flags.Encoded} for the flags supplied as a string
 * @category models
 */
export const Flags = S.String.pipe(
  S.decodeTo(S.String.check(S.isMaxLength(600_000)), flagsVocabulary),
  $I.annotate("Flags", {
    description: "A row's decision as text: the flags the contract's RowDecision is stored as"
  }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)
export type Flags = typeof Flags.Type
export declare namespace Flags {
  /**
   * The `Flags` shape as it is encoded.
   *
   * @see {@link Flags} for the schema that checks the flags supplied as a string
   * @category models
   */
  export type Encoded = string
}

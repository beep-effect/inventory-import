/**
 * A row's decision as the flags text a command carries and an event records.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../internal/identity.ts"
import { flagsVocabulary } from "../internal/pascalReviewText.ts"

/**
 * A row's decision as flags text
 *
 * **Details**
 *
 * The codec for the row's stored decision flags.
 *
 * @see {@link FlagsText.Encoded} for the flags text supplied as a string
 * @category models
 */
export const FlagsText = S.String.pipe(
  S.decodeTo(S.String, flagsVocabulary),
  S.decodeTo(S.fromJsonString(RowDecision)),
  $I.annotate("FlagsText", {
    description: "A row's decision as flags text"
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    decodeOption: S.decodeOption(schema),
    encodeEffect: S.encodeEffect(schema),
    encodeOption: S.encodeOption(schema),
    equivalence: S.toEquivalence(schema)
  }))
)

export type FlagsText = typeof FlagsText.Type

export declare namespace FlagsText {
  /**
   * The `FlagsText` shape as it is encoded.
   *
   * @see {@link FlagsText} for the schema that checks the flags text supplied as a string
   * @category models
   */
  export type Encoded = string
}

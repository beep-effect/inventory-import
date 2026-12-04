/**
 * A row's decision as the flags text a command carries and an event records.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../internal/identity.ts"
import { flagsVocabulary } from "../internal/pascalReviewText.ts"

/**
 * The codec for the row's stored decision flags.
 *
 * @category models
 * @since 0.0.0
 */
export const FlagsText = S.String.pipe(
  S.decodeTo(S.String, flagsVocabulary),
  S.decodeTo(S.fromJsonString(RowDecision)),
  $I.annotate("FlagsText", {
    description: "A row's decision as flags text"
  })
)

export type FlagsText = typeof FlagsText.Type

export declare namespace FlagsText {
  export type Encoded = string
}

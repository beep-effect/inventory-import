/**
 * A row's decision as the flags text a command carries and an event records.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { $I } from "../internal/identity.ts"

/**
 * The codec for the row's stored decision flags.
 *
 * @category models
 * @since 0.0.0
 */
export const FlagsText = S.fromJsonString(RowDecision).pipe($I.annotate("FlagsText", {
  description: "A row's decision as flags text"
}))

/**
 * The decision read from flags text.
 *
 * @category models
 * @since 0.0.0
 */
export type FlagsText = typeof FlagsText.Type

/**
 * The one text in which the flags are written.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace FlagsText {
  export type Encoded = string
}

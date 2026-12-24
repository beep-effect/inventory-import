/**
 * Case names kept in bookmarked review gallery URLs.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../internal/identity.ts"

/**
 * A case of the review gallery
 *
 * @see {@link GalleryState.Encoded} for the input alternatives including `"default"` and `"stored"`
 * @category models
 */
// literal-case: the state query parameter in bookmarked gallery URLs.
export const GalleryState = LiteralKit([
  "default",
  "stored",
  "elsewhere",
  "settled",
  "unmatched",
  "readonly",
  "loading",
  "empty",
  "clear",
  "error",
  "big",
  "parent",
  "months",
  "weak"
]).pipe(
  $I.annotate("GalleryState", { description: "A case of the review gallery" }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type GalleryState = typeof GalleryState.Type

export declare namespace GalleryState {
  /**
   * One of the case names stored in the gallery URL.
   *
   * @see {@link GalleryState} for the schema that distinguishes the cases including `"default"` and `"stored"`
   * @category models
   */
  export type Encoded =
    | "default"
    | "stored"
    | "elsewhere"
    | "settled"
    | "unmatched"
    | "readonly"
    | "loading"
    | "empty"
    | "clear"
    | "error"
    | "big"
    | "parent"
    | "months"
    | "weak"
}

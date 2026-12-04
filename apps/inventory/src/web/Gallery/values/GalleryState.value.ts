/**
 * Case names kept in bookmarked review gallery URLs.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../internal/identity.ts"

/**
 * A case of the review gallery
 *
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
]).pipe($I.annotate("GalleryState", { description: "A case of the review gallery" }))

export type GalleryState = typeof GalleryState.Type

export declare namespace GalleryState {
  /**
   * One of the case names stored in the gallery URL.
   *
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

/**
 * Where a resize key was pressed: on the resize handle, or on its heading's menu button.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Where a resize key was pressed: on the resize handle, or on its heading's menu button.
 *
 * @category models
 */
export const ResizeKeyAt = LiteralKit(["Handle", "Heading"]).pipe(
  $I.annotate("ResizeKeyAt", { description: "Where a resize key was pressed." })
)

/**
 * Runtime type of {@link ResizeKeyAt}.
 *
 * @category models
 */
export type ResizeKeyAt = typeof ResizeKeyAt.Type

/**
 * Companion namespace for {@link ResizeKeyAt}.
 *
 * @category type-level
 */
export declare namespace ResizeKeyAt {
  /**
   * Encoded form of {@link ResizeKeyAt}.
   *
   * @category type-level
   */
  export type Encoded = "Handle" | "Heading"
}

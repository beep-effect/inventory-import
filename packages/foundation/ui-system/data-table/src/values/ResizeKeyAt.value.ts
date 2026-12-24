/**
 * Where a resize key was pressed: on the resize handle, or on its heading's menu button.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Where a resize key was pressed.
 *
 * **Details**
 *
 * Where a resize key was pressed: on the resize handle, or on its heading's menu button.
 *
 * @see {@link ResizeKeyAt.Encoded} for the input alternatives `"Handle"` and `"Heading"`
 * @category models
 */
export const ResizeKeyAt = LiteralKit(["Handle", "Heading"]).pipe(
  $I.annotate("ResizeKeyAt", { description: "Where a resize key was pressed." })
)

export type ResizeKeyAt = typeof ResizeKeyAt.Type

export declare namespace ResizeKeyAt {
  /**
   * Encoded form of {@link ResizeKeyAt}.
   *
   * @see {@link ResizeKeyAt} for the schema that distinguishes the cases `"Handle"` and `"Heading"`
   * @category models
   */
  export type Encoded = "Handle" | "Heading"
}

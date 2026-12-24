/**
 * A key pressed on a column's resize handle or heading, as the resize rules read it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * What a key does at a resize handle: narrow, widen, reset, enter the handle or leave it.
 *
 * **Details**
 *
 * What a key does at a resize handle, or at the heading it belongs to.
 *
 * @see {@link ResizeKey.Encoded} for the input alternatives including `"Narrow"` and `"Widen"`
 * @category models
 */
export const ResizeKey = LiteralKit(["Narrow", "Widen", "Reset", "Enter", "Leave"]).pipe(
  $I.annotate("ResizeKey", {
    description: "What a key does at a resize handle: narrow, widen, reset, enter the handle or leave it."
  })
)

export type ResizeKey = typeof ResizeKey.Type

export declare namespace ResizeKey {
  /**
   * Encoded form of {@link ResizeKey}.
   *
   * @see {@link ResizeKey} for the schema that distinguishes the cases including `"Narrow"` and `"Widen"`
   * @category models
   */
  export type Encoded = "Narrow" | "Widen" | "Reset" | "Enter" | "Leave"
}

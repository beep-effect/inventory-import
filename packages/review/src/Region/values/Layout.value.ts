/**
 * Selects a review layout for the available page width.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The review layout for the available page width
 *
 * **Details**
 *
 * The review's layout: a table when the page has 1101px, a shorter table on a tablet, one decision at a time on a phone.
 *
 * Which review layout the available width selects.
 *
 * @see {@link Layout.Encoded} for the input alternatives including `"Wide"` and `"Medium"`
 * @category models
 */
export const Layout = LiteralKit(["Wide", "Medium", "Narrow"]).pipe(
  $I.annotate("Layout", { description: "The review layout for the available page width" })
)

export type Layout = typeof Layout.Type
export declare namespace Layout {
  /**
   * The encoded value of `Layout`, written out.
   *
   * @see {@link Layout} for the schema that distinguishes the cases including `"Wide"` and `"Medium"`
   * @category models
   */
  export type Encoded = "Wide" | "Medium" | "Narrow"
}

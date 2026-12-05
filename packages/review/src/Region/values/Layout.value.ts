/**
 * `Layout`, as `internal/schema/vocabulary.ts` first wrote it.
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
 * @category models
 */
export const Layout = LiteralKit(["Wide", "Medium", "Narrow"]).pipe(
  $I.annotate("Layout", { description: "The review layout for the available page width" })
)

/** Which review layout the available width selects. */
export type Layout = typeof Layout.Type
export declare namespace Layout {
  /**
   * The encoded value of `Layout`, written out.
   *
   * @category models
   */
  export type Encoded = "Wide" | "Medium" | "Narrow"
}

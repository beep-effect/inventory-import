/**
 * `Layout`, as `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("parts")`).
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("parts")

/** The review's layout: a table when the page has 1101px, a shorter table on a tablet, one decision at a time on a phone. */
export const Layout = LiteralKit(["Wide", "Medium", "Narrow"]).pipe(
  $I.annoteSchema("Layout", { description: "The review layout for the available page width" })
)

/** Which review layout the available width selects. */
export type Layout = typeof Layout.Type
/** The encoded value of `Layout`, written out. */
export declare namespace Layout {
  export type Encoded = "Wide" | "Medium" | "Narrow"
}

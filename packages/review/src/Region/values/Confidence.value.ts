/**
 * `Confidence`, as `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/** How sure a fix's source is, in a word, never a percentage. */
export const Confidence = LiteralKit(["High", "Medium", "Low"]).pipe(
  $I.annoteSchema("Confidence", { description: "How sure a fix's source is, in a word, never a percentage." })
)

/** The decoded value of `Confidence`. */
export type Confidence = typeof Confidence.Type
/** The encoded value of `Confidence`, written out. */
export declare namespace Confidence {
  export type Encoded = "High" | "Medium" | "Low"
}

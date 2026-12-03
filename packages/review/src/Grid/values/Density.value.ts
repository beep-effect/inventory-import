/**
 * `Density`, the table's row height, as `Density.atoms.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("Density")`).
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("Density")

/** 36 px rows, or 44 px with more air between them. */
export const Density = LiteralKit(["Compact", "Comfortable"]).pipe(
  $I.annoteSchema("Density", { description: "The table's row height: compact (36 px) or comfortable (44 px)" })
)
/** The decoded value of `Density`. */
export type Density = typeof Density.Type
/** `Density` as it is stored. */
export declare namespace Density {
  export type Encoded = "Compact" | "Comfortable"
}

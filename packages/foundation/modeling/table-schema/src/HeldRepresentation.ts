/**
 * How a row holds the presence or absence of a field that a named cell reads.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * How a decoded row holds the presence or absence of one field.
 *
 * **Details**
 *
 * The outer representation of a decoded field, independently of its table data type.
 *
 * @see {@link HeldRepresentation.Encoded} for the input alternatives including `"Plain"` and `"Option"`
 * @category models
 */
export const HeldRepresentation = LiteralKit(["Plain", "Option", "Nullable", "Undefinable", "Nullish", "Unknown"]).pipe(
  $I.annotate("HeldRepresentation", { description: "How a decoded row holds the presence or absence of one field." })
)

export type HeldRepresentation = typeof HeldRepresentation.Type

export declare namespace HeldRepresentation {
  /**
   * `HeldRepresentation` on the wire.
   *
   * @see {@link HeldRepresentation} for the schema that distinguishes the cases including `"Plain"` and `"Option"`
   * @category models
   */
  export type Encoded = "Plain" | "Option" | "Nullable" | "Undefinable" | "Nullish" | "Unknown"
}

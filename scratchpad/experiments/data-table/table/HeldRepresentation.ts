/**
 * How a row holds the presence or absence of a field that a named cell reads.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/** The outer representation of a decoded field, independently of its table data type. */
export const HeldRepresentation = LiteralKit(["Plain", "Option", "Nullable", "Undefinable", "Nullish", "Unknown"]).pipe(
  $I.annotate("HeldRepresentation", { description: "How a decoded row holds the presence or absence of one field." })
)

/** The runtime type of {@link HeldRepresentation}. */
export type HeldRepresentation = typeof HeldRepresentation.Type

/** Encoded forms of {@link HeldRepresentation}. */
export declare namespace HeldRepresentation {
  /** Encoded form of {@link HeldRepresentation}. */
  export type Encoded = "Plain" | "Option" | "Nullable" | "Undefinable" | "Nullish" | "Unknown"
}

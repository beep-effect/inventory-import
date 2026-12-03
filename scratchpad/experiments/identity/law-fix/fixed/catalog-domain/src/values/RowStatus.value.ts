/**
 * Where a row of the review stands, as the review gives it and a confirm's plan reads it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/** Where a row stands. The four counts add up to the rows of the file. `needs` splits into decision and cannot (`RowOutcome`). */
export const RowStatus = LiteralKit(["ready", "needs", "out", "already"]).pipe($I.annotate("RowStatus", {
  description: "Where a row stands: ready, needs the person, left out, or already there"
}))
/** The decoded value of `RowStatus`. */
export type RowStatus = typeof RowStatus.Type
/** `RowStatus` on the wire. */
export declare namespace RowStatus {
  export type Encoded = "ready" | "needs" | "out" | "already"
}

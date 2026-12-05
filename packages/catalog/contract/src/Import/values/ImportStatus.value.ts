/**
 * The lifecycle status shared by the import detail and history.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * An open, confirmed, or taken-back import.
 *
 * **Details**
 *
 * The decoded import status.
 *
 * @category models
 */
export const ImportStatus = LiteralKit(["Open", "Imported", "TakenBack"]).pipe(
  $I.annotate("ImportStatus", { description: "An open, confirmed, or taken-back import." })
)
export type ImportStatus = typeof ImportStatus.Type
export declare namespace ImportStatus {
  /**
   * The encoded import status.
   *
   * @category models
   */
  export type Encoded = "Open" | "Imported" | "TakenBack"
}

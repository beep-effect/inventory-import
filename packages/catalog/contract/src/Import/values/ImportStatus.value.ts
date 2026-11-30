/**
 * The lifecycle status shared by the import detail and history.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** An open, confirmed, or taken-back import. */
export const ImportStatus = LiteralKit(["open", "imported", "takenBack"])
/** The decoded import status. */
export type ImportStatus = typeof ImportStatus.Type
/** The encoded import status. */
export declare namespace ImportStatus {
  export type Encoded = "open" | "imported" | "takenBack"
}

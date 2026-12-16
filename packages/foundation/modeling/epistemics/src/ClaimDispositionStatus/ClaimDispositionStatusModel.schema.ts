/**
 * The status vocabulary of a durable claim disposition.
 *
 * **Details**
 *
 * An unresolved conflict is not a disposition, so the vocabulary has no member for it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Status of a durable claim disposition.
 *
 * **Details**
 *
 * The vocabulary is deliberately three members: a disposition is either the standing one (`Active`), a recorded
 * rejection (`Rejected`), or displaced by a later disposition (`Superseded`).
 *
 * **Example** (Recognising a rejected status)
 *
 * ```ts
 * import { ClaimDispositionStatus } from "@beep/epistemics/ClaimDispositionStatus/ClaimDispositionStatusModel"
 *
 * ClaimDispositionStatus.is.Rejected("Rejected") // => true
 * ```
 *
 * @category models
 */
export const ClaimDispositionStatus = LiteralKit(["Active", "Rejected", "Superseded"]).pipe(
  $I.annotate("ClaimDispositionStatus", {
    description: "Status of a durable claim disposition."
  })
)

export type ClaimDispositionStatus = typeof ClaimDispositionStatus.Type

export declare namespace ClaimDispositionStatus {
  /**
   * Encoded representation of {@link ClaimDispositionStatus}.
   *
   * @category models
   */
  export type Encoded = "Active" | "Rejected" | "Superseded"
}

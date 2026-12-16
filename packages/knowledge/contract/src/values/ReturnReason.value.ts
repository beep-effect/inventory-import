/**
 * Why a reviewer returned a proposal.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Why a reviewer returned a proposal.
 *
 * @see {@link ReturnReason.Encoded} for the reason codes for returning a proposal.
 * @category models
 */
export const ReturnReason = LiteralKit([
  "EvidenceDoesNotSay",
  "WrongStep",
  "WrongStart",
  "AlreadyPublished",
  "NotABlocker",
  "NeedsAnotherReason"
]).pipe($I.annotate("ReturnReason", { description: "Why a reviewer returned a proposal." }))
export type ReturnReason = typeof ReturnReason.Type
export declare namespace ReturnReason {
  /**
   * The encoded form of ReturnReason.
   *
   * @see {@link ReturnReason} for rejecting unknown return codes.
   * @category models
   */
  export type Encoded =
    | "EvidenceDoesNotSay"
    | "WrongStep"
    | "WrongStart"
    | "AlreadyPublished"
    | "NotABlocker"
    | "NeedsAnotherReason"
}

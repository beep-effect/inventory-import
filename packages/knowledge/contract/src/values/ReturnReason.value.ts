/**
 * Why a reviewer returned a proposal.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Why a reviewer returned a proposal.
 *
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

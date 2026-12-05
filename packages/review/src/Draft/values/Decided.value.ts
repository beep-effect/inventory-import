/**
 * `Decided`, as `internal/schema/vocabulary.ts` first wrote it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * What made a ready row ready: the rules, or the person's own answer
 *
 * **Details**
 *
 * Why a ready row is ready, when something happened to it: the rules fixed it, or the person decided.
 *
 * @category models
 */
export const Decided = LiteralKit(["Auto", "Accepted", "Kept", "Edited"]).pipe(
  $I.annotate("Decided", { description: "What made a ready row ready: the rules, or the person's own answer" })
)

/** The decoded value of `Decided`. */
export type Decided = typeof Decided.Type
export declare namespace Decided {
  /**
   * The encoded value of `Decided`, written out.
   *
   * @category models
   */
  export type Encoded = "Auto" | "Accepted" | "Kept" | "Edited"
}

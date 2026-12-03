/**
 * `Decided`, as `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/** Why a ready row is ready, when something happened to it: the rules fixed it, or the person decided. */
export const Decided = LiteralKit(["Auto", "Accepted", "Kept", "Edited"]).pipe(
  $I.annoteSchema("Decided", { description: "What made a ready row ready: the rules, or the person's own answer" })
)

/** The decoded value of `Decided`. */
export type Decided = typeof Decided.Type
/** The encoded value of `Decided`, written out. */
export declare namespace Decided {
  export type Encoded = "Auto" | "Accepted" | "Kept" | "Edited"
}

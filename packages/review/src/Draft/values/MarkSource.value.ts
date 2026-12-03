/**
 * `MarkSource`, as `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { FixSource } from "../../Region/values/FixSource.value.ts"
import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/** A fix's source as the screen says it: `Unknown` when the caller did not name one. */
export const MarkSource = LiteralKit([...FixSource.literals, "Unknown"]).pipe(
  $I.annoteSchema("MarkSource", {
    description: "A fix's source as the screen says it: `Unknown` when the caller did not name one."
  })
)

/** The decoded value of `MarkSource`. */
export type MarkSource = typeof MarkSource.Type
/** The encoded value of `MarkSource`, written out. */
export declare namespace MarkSource {
  export type Encoded = "Rule" | "Model" | "Unknown"
}

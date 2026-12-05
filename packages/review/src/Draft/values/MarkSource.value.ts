/**
 * `MarkSource`, as `internal/schema/vocabulary.ts` first wrote it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { FixSource } from "../../Region/values/FixSource.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * A fix's source as the screen says it: `Unknown` when the caller did not name one.
 *
 * @category models
 */
export const MarkSource = LiteralKit([...FixSource.literals, "Unknown"]).pipe(
  $I.annotate("MarkSource", {
    description: "A fix's source as the screen says it: `Unknown` when the caller did not name one."
  })
)

/** The decoded value of `MarkSource`. */
export type MarkSource = typeof MarkSource.Type
export declare namespace MarkSource {
  /**
   * The encoded value of `MarkSource`, written out.
   *
   * @category models
   */
  export type Encoded = "Rule" | "Model" | "Unknown"
}

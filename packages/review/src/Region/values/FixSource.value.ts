/**
 * `FixSource`, as `internal/schema/vocabulary.ts` first wrote it; its identity is the one it had there
 * (`$ReviewId.create("ReviewRegion")`).
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $ReviewId } from "../../internal/identity.ts"

const $I = $ReviewId.create("ReviewRegion")

/** Who prepared a fix: a fixed rule or a model. */
export const FixSource = LiteralKit(["Rule", "Model"]).pipe(
  $I.annoteSchema("FixSource", { description: "Who prepared a fix: a fixed rule or a model." })
)

/** The decoded value of `FixSource`. */
export type FixSource = typeof FixSource.Type
/** The encoded value of `FixSource`, written out. */
export declare namespace FixSource {
  export type Encoded = "Rule" | "Model"
}

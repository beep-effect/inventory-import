/**
 * `FixSource`, as `internal/schema/vocabulary.ts` first wrote it.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * Who prepared a fix: a fixed rule or a model.
 *
 * @category models
 */
export const FixSource = LiteralKit(["Rule", "Model"]).pipe(
  $I.annotate("FixSource", { description: "Who prepared a fix: a fixed rule or a model." })
)

/** The decoded value of `FixSource`. */
export type FixSource = typeof FixSource.Type
/** The encoded value of `FixSource`, written out. */
export declare namespace FixSource {
  export type Encoded = "Rule" | "Model"
}

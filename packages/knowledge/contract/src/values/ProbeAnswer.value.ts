/**
 * Whether a dependency check held or could be performed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Whether a dependency check held or could be performed.
 *
 * @category models
 */
export const ProbeAnswer = LiteralKit(["Holds", "Fails", "NotChecked"]).pipe(
  $I.annotate("ProbeAnswer", { description: "Whether a dependency check held or could be performed." })
)
export type ProbeAnswer = typeof ProbeAnswer.Type
export declare namespace ProbeAnswer {
  /**
   * The encoded form of ProbeAnswer.
   *
   * @category models
   */
  export type Encoded = "Holds" | "Fails" | "NotChecked"
}

/**
 * A concrete check run outcome.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * A concrete check run outcome.
 *
 * @category models
 */
export const Conclusion = LiteralKit(["Success", "Failure", "Cancelled", "Skipped"]).pipe(
  $I.annotate("Conclusion", { description: "A concrete check run outcome." })
)
export type Conclusion = typeof Conclusion.Type
export declare namespace Conclusion {
  /**
   * The encoded form of Conclusion.
   *
   * @category models
   */
  export type Encoded = "Success" | "Failure" | "Cancelled" | "Skipped"
}

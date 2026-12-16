/**
 * A numbered step in a goal plan.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * A numbered step in a goal plan.
 *
 * @see {@link WorkItemRef.Encoded} for the numbered goal step string.
 * @category models
 */
export const WorkItemRef = S.String.check(S.isPattern(/^goals\/[a-z0-9]+(?:-[a-z0-9]+)*#[1-9][0-9]*$/)).pipe(
  S.brand("WorkItemRef"),
  $I.annotate("WorkItemRef", { description: "A numbered step in a goal plan." })
)
export type WorkItemRef = typeof WorkItemRef.Type
export declare namespace WorkItemRef {
  /**
   * The encoded form of WorkItemRef.
   *
   * @see {@link WorkItemRef} for checking the goal slug and positive step number.
   * @category models
   */
  export type Encoded = string
}

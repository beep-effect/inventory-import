/**
 * The reasons this app reserves an organization's model calls.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/** The table assistant's request or the editor's check that the key works. */
export const ModelCallPurpose = S.Literals(["View", "Check"]).annotate({
  identifier: $I.id("ModelCallPurpose"),
  description: "The table assistant's request or the editor's check that the key works."
})

/** A purpose accepted by the allowance. */
export type ModelCallPurpose = typeof ModelCallPurpose.Type

export declare namespace ModelCallPurpose {
  /** A purpose as it crosses a boundary. */
  export type Encoded = "View" | "Check"
}

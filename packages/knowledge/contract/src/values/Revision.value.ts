/**
 * Publication head, starting at zero.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Publication head, starting at zero.
 *
 * @see {@link Revision.Encoded} for the numeric revision.
 * @category models
 */
export const Revision = S.Natural.pipe($I.annotate("Revision", { description: "Publication head, starting at zero." }))
export type Revision = typeof Revision.Type
export declare namespace Revision {
  /**
   * The encoded form of Revision.
   *
   * @see {@link Revision} for checking for a nonnegative integer.
   * @category models
   */
  export type Encoded = number
}

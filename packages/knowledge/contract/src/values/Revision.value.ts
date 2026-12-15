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
 * @category models
 */
export const Revision = S.Natural.pipe($I.annotate("Revision", { description: "Publication head, starting at zero." }))
export type Revision = typeof Revision.Type
export declare namespace Revision {
  /**
   * The encoded form of Revision.
   *
   * @category models
   */
  export type Encoded = number
}

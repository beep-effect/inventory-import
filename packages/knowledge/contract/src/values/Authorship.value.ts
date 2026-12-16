/**
 * Who wrote the cited source relative to the proposing session.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Who wrote the cited source relative to the proposing session.
 *
 * @see {@link Authorship.Encoded} for the source attribution labels.
 * @category models
 */
export const Authorship = LiteralKit(["Independent", "SelfSourced", "AuthorUnknown"]).pipe(
  $I.annotate("Authorship", { description: "Who wrote the cited source relative to the proposing session." })
)
export type Authorship = typeof Authorship.Type
export declare namespace Authorship {
  /**
   * The encoded form of Authorship.
   *
   * @see {@link Authorship} for checking how the author relates to the proposer.
   * @category models
   */
  export type Encoded = "Independent" | "SelfSourced" | "AuthorUnknown"
}

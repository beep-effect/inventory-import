/**
 * Who wrote the cited source relative to the proposing session.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Who wrote the cited source relative to the proposing session.
 *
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
   * @category models
   */
  export type Encoded = "Independent" | "SelfSourced" | "AuthorUnknown"
}

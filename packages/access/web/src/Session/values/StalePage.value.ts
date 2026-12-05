/**
 * Why a page is no longer its member's, and who it was for: its session ended, or it is another member's now.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { NotSignedInCause } from "@inventory/kernel/AccessError"

import { $I } from "../../internal/identity.ts"
import { StaleAnotherMember } from "./StaleAnotherMember.value.ts"
import { StaleNoSession } from "./StaleNoSession.value.ts"

/**
 * Why a page is no longer its member's.
 *
 * **Details**
 *
 * Why a page is no longer its member's. `had` is who the page was for.
 *
 * @category models
 */
export const StalePage = NotSignedInCause.mapMembers(() => Tuple.make(StaleNoSession, StaleAnotherMember)).pipe(
  S.toTaggedUnion("cause"),
  $I.annotate("StalePage", { description: "Why a page is no longer its member's." })
)

export type StalePage = typeof StalePage.Type

export declare namespace StalePage {
  /**
   * The reason the page is stale, distinguishing an absent session from a different signed-in member.
   *
   * @category models
   */
  export type Encoded = StaleNoSession.Encoded | StaleAnotherMember.Encoded
}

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
 * The {@link NotSignedInCause} selects {@link StaleNoSession} or {@link StaleAnotherMember}.
 * `had` identifies the page's previous member.
 *
 * @see {@link StalePage.Encoded} for the two possible causes of a stale page
 * @category models
 */
export const StalePage = NotSignedInCause.mapMembers(() => Tuple.make(StaleNoSession, StaleAnotherMember)).pipe(
  S.toTaggedUnion("cause"),
  $I.annotate("StalePage", { description: "Why a page is no longer its member's." })
)

export type StalePage = typeof StalePage.Type

export declare namespace StalePage {
  /**
   * Either {@link StaleNoSession.Encoded} or {@link StaleAnotherMember.Encoded}, according to the cause.
   *
   * @see {@link StalePage} for the schema that distinguishes a lost session from a changed member
   * @category models
   */
  export type Encoded = StaleNoSession.Encoded | StaleAnotherMember.Encoded
}

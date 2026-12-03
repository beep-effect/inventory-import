/**
 * Why a page is no longer its member's, and who it was for: its session ended, or it is another member's now.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { NotSignedInCause } from "@inventory/kernel/AccessError"

import { $AccessWebId } from "../../internal/identity.ts"
import { StaleAnotherMember } from "./StaleAnotherMember.value.ts"
import { StaleNoSession } from "./StaleNoSession.value.ts"

const $I = $AccessWebId.create("Session")

/** Why a page is no longer its member's. `had` is who the page was for. */
export const StalePage = NotSignedInCause.mapMembers(() => Tuple.make(StaleNoSession, StaleAnotherMember)).pipe(
  S.toTaggedUnion("cause"),
  $I.annoteSchema("StalePage", { description: "Why a page is no longer its member's." })
)

/** Why a page is stale and who it belonged to. */
export type StalePage = typeof StalePage.Type

/** The stale page as its schema encodes it. */
export declare namespace StalePage {
  export type Encoded = StaleNoSession.Encoded | StaleAnotherMember.Encoded
}

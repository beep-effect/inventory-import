/**
 * The identity and owner of a saved optimistic press, kept until its read reconciles.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { MemberKeyOrEmpty } from "@inventory/kernel/Member"

import { $I } from "./internal/identity.ts"

/**
 * A saved optimistic press awaiting reconciliation
 *
 * **Details**
 *
 * A completed press and the member key it was sent under.
 *
 * @see {@link SavedPress.Encoded} for the `press` and `member` fields
 * @category models
 */
export class SavedPress extends S.Opaque<SavedPress, { readonly brand: unique symbol }>()(
  S.Struct({
    press: S.Finite.annotateKey({ description: "The number assigned to the press" }),
    member: MemberKeyOrEmpty.annotateKey({
      description: "The member key at the time of the press, empty when signed out"
    })
  }).pipe($I.annotate("SavedPress", { description: "A saved optimistic press awaiting reconciliation" }))
) {}

export declare namespace SavedPress {
  /**
   * The encoded form accepted by the `SavedPress` schema, with `press`, `member`.
   *
   * @see {@link SavedPress} for the schema that checks the `press` and `member` fields
   * @category models
   */
  export interface Encoded {
    readonly press: number
    readonly member: string
  }
}

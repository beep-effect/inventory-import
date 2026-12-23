/**
 * The browser keeps a small signed access record for each prepared membership.
 * The active grant is a fence, independent of the membership and the file identity.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"
import { codecStatics } from "@beep/schema/Wire"

import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"

import { $I } from "../../../internal/identity.ts"
import { Prepared } from "./Prepared.value.ts"

/**
 * Prepared local CSV workspaces on this origin
 *
 * **Details**
 *
 * Only the selected grant can open. An unresolved online check disables every previous grant.
 *
 * @see {@link OfflineIndex.Encoded} for the saved index
 * @category models
 */
export class OfflineIndex extends S.Opaque<OfflineIndex, { readonly brand: unique symbol }>()(
  S.Struct({
    active: S.OptionFromNullOr(Uuid).annotateKey({ description: "The only current grant" }),
    entries: S.Array(Prepared).annotateKey({ description: "All memberships, including pending deletions" })
  }).pipe($I.annotate("OfflineIndex", { description: "Prepared local CSV workspaces on this origin" }))
) {
  static readonly empty = this.make({ active: O.none(), entries: [] })
  static readonly Text = S.fromJsonString(this).pipe(withStatics(codecStatics))
}
export declare namespace OfflineIndex {
  /**
   * Durable index, containing no session credential or file contents.
   *
   * @see {@link OfflineIndex} for the schema that checks the index
   * @category models
   */
  export interface Encoded {
    readonly active: string | null
    readonly entries: ReadonlyArray<Prepared.Encoded>
  }
}

/**
 * The earlier of the session end and one day from the verified check. Recalculate this even for a signed answer.
 *
 * @category getters
 */
export const cutoff = (claim: { readonly sessionEnds: DateTime.Utc; readonly checkedAt: DateTime.Utc }) =>
  DateTime.min(claim.sessionEnds, DateTime.addDuration(claim.checkedAt, "24 hours"))

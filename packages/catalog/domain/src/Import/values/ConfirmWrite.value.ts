/**
 * One confirm of an import, as it is written in one atomic batch. The one thing not to break: one id for each row the
 * plan creates, so no ready row is left out of the write without a word.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"

import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { Activity } from "@inventory/kernel/Activity"

import { ConfirmPlan } from "../../values/ConfirmPlan.value.ts"
import { PlannedRow } from "../../values/PlannedRow.value.ts"
import { ItemsAsRead } from "./ItemsAsRead.value.ts"

/** One confirm, as it is written: its plan, the ids its new items take, and its audit line, in one atomic batch. */
export class ConfirmWrite extends S.Opaque<ConfirmWrite, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: ImportId,
    fileName: S.String.pipe(S.annotateKey({ description: "The import's file, for the audit line" })),
    confirm: ConfirmId,
    expected: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({
        description:
          "The draft's revision the plan was worked out from: the confirm is written only while the draft is still at it"
      })
    ),
    unsaved: DecisionDelta.pipe(
      S.annotateKey({
        description:
          "The confirming person's own decisions not saved yet, already in the plan: saved under their name in the same write"
      })
    ),
    // The stored items, created rows and suggestions the confirm's judgement of its decisions across a re-match read:
    // the confirm is written only while they are still so. Given as the class itself, which an annotation would
    // rebuild into a plain struct.
    read: ItemsAsRead,
    plan: ConfirmPlan,
    itemIds: S.Array(ItemId).pipe(
      S.annotateKey({ description: "One id per row the plan creates, in the plan's order, made by the handler" })
    ),
    audit: Activity.pipe(
      S.annotateKey({ description: '"Imported items": its detail is filled in by the batch from what it counted' })
    )
  })
    // A store pairs the rows the plan creates with the ids in order, and a pairing stops at the shorter list: with
    // an id missing, a ready row would be left out of the write without a word.
    .check(
      S.makeFilter((write) => write.itemIds.length === A.filter(write.plan.rows, PlannedRow.guards.ready).length, {
        description: "One id for each row the plan creates"
      })
    )
    .annotate({ identifier: "ConfirmWrite", description: "One confirm of an import, as it is written" })
) {}
/** `ConfirmWrite` on the wire. */
export declare namespace ConfirmWrite {
  export interface Encoded {
    readonly draft: string
    readonly fileName: string
    readonly confirm: string
    readonly expected: number
    readonly unsaved: DecisionDelta.Encoded
    readonly read: ItemsAsRead.Encoded
    readonly plan: ConfirmPlan.Encoded
    readonly itemIds: ReadonlyArray<string>
    readonly audit: {
      readonly id: string
      readonly organizationId: string
      readonly actorId: string
      readonly actorName: string
      readonly action: string
      readonly detail: string
      readonly agent: string | null
      readonly reference: string | null
      readonly createdAt: string
    }
  }
}

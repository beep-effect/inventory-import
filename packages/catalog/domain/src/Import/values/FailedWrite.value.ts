/**
 * A confirm or take-back that died on our side, as its audit line is written. The one thing not to break: the line is
 * written only while nothing the attempt sent is stored, so it never says nothing was written of a write that landed.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Activity } from "@inventory/kernel/Activity"

import { $I } from "../../internal/identity.ts"
import { FailedKind, failedAction } from "./FailedKind.value.ts"

class ConfirmFailed extends S.Opaque<ConfirmFailed, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Confirm"),
    draft: ImportId,
    confirms: S.Array(ConfirmId).pipe(
      S.annotateKey({
        description:
          "The confirms the request sent to be written, one per try; none when it died before it sent one. The line is written only while none of them is stored"
      })
    ),
    line: Activity.pipe(
      S.annotateKey({ description: `"${failedAction.Confirm}": its detail is filled in by the store, the file's name` })
    )
  }).pipe($I.annotate("ConfirmFailed", { description: "A confirm that died on our side, as its line is written" }))
) {}

class TakeBackFailed extends S.Opaque<TakeBackFailed, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("TakeBack"),
    draft: ImportId,
    takeBack: S.String.check(S.isUUID()).pipe(
      S.annotateKey({
        description:
          "The take-back's own id, made before anything was read: the line is written only while no confirm is marked with it"
      })
    ),
    line: Activity.pipe(
      S.annotateKey({
        description: `"${failedAction.TakeBack}": its detail is filled in by the store, the file's name`
      })
    )
  }).pipe(
    $I.annotate("TakeBackFailed", {
      description: "A take-back that died on our side, as its line is written"
    })
  )
) {}

/**
 * A confirm or take-back that died on our side
 *
 * **Details**
 *
 * A confirm or take-back that died on our side, as its audit line is written: on its own, after the failed write,
 * so the write's rollback cannot take the line with it. Built with `FailedWrite.cases.confirm.make` and
 * `.cases.takeBack.make`, told apart with `FailedWrite.match`.
 *
 * @category models
 */
export const FailedWrite = FailedKind.mapMembers(() => Tuple.make(ConfirmFailed, TakeBackFailed)).pipe(
  $I.annotate("FailedWrite", { description: "A confirm or take-back that died on our side" }),
  S.toTaggedUnion("kind")
)
export type FailedWrite = typeof FailedWrite.Type
export declare namespace FailedWrite {
  /**
   * The `FailedWrite` shape as it is encoded.
   *
   * @category models
   */
  export type Encoded =
    | {
        readonly kind: "Confirm"
        readonly draft: string
        readonly confirms: ReadonlyArray<string>
        readonly line: {
          readonly id: string
          readonly organizationId: string
          readonly actorId: string
          readonly actorName: string
          readonly action: string
          readonly actionLabel?: string
          readonly detail: string
          readonly agent: string | null
          readonly operator: string | null
          readonly reference: string | null
          readonly createdAt: string
        }
      }
    | {
        readonly kind: "TakeBack"
        readonly draft: string
        readonly takeBack: string
        readonly line: {
          readonly id: string
          readonly organizationId: string
          readonly actorId: string
          readonly actorName: string
          readonly action: string
          readonly actionLabel?: string
          readonly detail: string
          readonly agent: string | null
          readonly operator: string | null
          readonly reference: string | null
          readonly createdAt: string
        }
      }
}

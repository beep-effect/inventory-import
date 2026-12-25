/**
 * A confirm the catalog's model took and wrote, whose write in today's tables was cut off: the request that would have
 * written it ended first. What is needed to write it as the person who pressed Import would have.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { DisplayName, Instant } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * A confirm the model holds, whose write in today's tables was cut off
 *
 * **Details**
 *
 * Who pressed Import and when, as the model recorded it, with the import's file and the revision its draft stands at.
 * The rows it writes are in the plan staged under `confirm`.
 *
 * @see {@link CutOffConfirm.Encoded} for fields such as `confirm` and `confirmedAt`
 * @category models
 */
export class CutOffConfirm extends S.Opaque<CutOffConfirm, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    importId: ImportId,
    confirm: ConfirmId,
    confirmedById: MemberId,
    confirmedByName: DisplayName.pipe(S.annotateKey({ description: "The name of the person who pressed Import" })),
    confirmedOperator: S.OptionFromNullOr(DisplayName).pipe(
      S.annotateKey({ description: "The operator signed in as that person at the press; none when there was none" })
    ),
    confirmedAt: Instant.pipe(S.annotateKey({ description: "When the model recorded the confirm" })),
    fileName: S.String.pipe(S.annotateKey({ description: "The import's file, for the audit line" })),
    revision: S.Int.pipe(S.annotateKey({ description: "The revision the open draft stands at" }))
  }).pipe(
    $I.annotate("CutOffConfirm", {
      description: "A confirm the model holds, whose write in today's tables was cut off"
    })
  )
) {}
export declare namespace CutOffConfirm {
  /**
   * The `CutOffConfirm` shape as it is encoded.
   *
   * @see {@link CutOffConfirm} for the schema that checks fields such as `confirm` and `confirmedAt`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly importId: string
    readonly confirm: string
    readonly confirmedById: string
    readonly confirmedByName: string
    readonly confirmedOperator: string | null
    readonly confirmedAt: Instant.Encoded
    readonly fileName: string
    readonly revision: number
  }
}

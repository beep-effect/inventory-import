/**
 * One take-back of an import, as it is written in one atomic batch: the confirms it reverses and its audit line.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Uuid } from "@inventory/catalog-contract/values/Uuid.value"
import { Activity } from "@inventory/kernel/Activity"

import { $I } from "../../internal/identity.ts"

/**
 * One take-back of an import, as it is written
 *
 * **Details**
 *
 * One take-back, as it is written: the confirms it reverses and its audit line, in one atomic batch.
 *
 * @category models
 */
export class TakeBackWrite extends S.Opaque<TakeBackWrite, { readonly brand: unique symbol }>()(
  S.Struct({
    draft: ImportId,
    fileName: S.String.pipe(S.annotateKey({ description: "The import's file, for the audit line" })),
    takeBack: Uuid.pipe(S.annotateKey({ description: "This take-back's own id" })),
    confirms: S.Array(ConfirmId).pipe(
      S.annotateKey({ description: "The confirms the person was shown; only those still in force are reversed" })
    ),
    audit: Activity.pipe(
      S.annotateKey({ description: '"TookBackAnImport": its detail is filled in by the batch from what it counted' })
    )
  }).pipe($I.annotate("TakeBackWrite", { description: "One take-back of an import, as it is written" }))
) {}
export declare namespace TakeBackWrite {
  /**
   * The `TakeBackWrite` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly draft: string
    readonly fileName: string
    readonly takeBack: string
    readonly confirms: ReadonlyArray<string>
    readonly audit: Activity.Encoded
  }
}

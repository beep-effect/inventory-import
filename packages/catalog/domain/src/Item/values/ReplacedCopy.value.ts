/**
 * What one replace of an item put aside. The one thing not to break: a take-back puts it back only while the item
 * is still on the version the replace made, and marks the copy `restored`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { ConfirmKey, Fields, Version } from "../ItemText.schema.ts"
import { ItemInstance } from "./ItemInstance.value.ts"

/**
 * What one replace of an item put aside, kept so a take-back can put it back
 *
 * **Details**
 *
 * What one replace put aside: the record and the version the item held, which import's confirm replaced it and who
 * confirmed, and the version the replace made. A take-back of that import puts it back while the item is still on
 * that version, and marks the copy `restored`.
 *
 * @see {@link ReplacedCopy.Encoded} for fields such as `item` and `importId`
 * @category models
 */
export class ReplacedCopy extends S.Opaque<ReplacedCopy, { readonly brand: unique symbol }>()(
  S.Struct({
    item: ItemInstance.pipe(S.annotateKey({ description: "The item that was replaced" })),
    importId: ImportKey.pipe(S.annotateKey({ description: "The import whose confirm replaced it" })),
    confirm: ConfirmKey.pipe(S.annotateKey({ description: "That confirm, as its sender names it" })),
    by: S.String.pipe(S.annotateKey({ description: "The member whose confirm replaced it" })),
    fields: Fields.pipe(S.annotateKey({ description: "The record the replace put aside, as one text" })),
    version: Version.pipe(S.annotateKey({ description: "The version of the record the replace put aside" })),
    replacedBy: Version.pipe(S.annotateKey({ description: "The version the replace made" })),
    restored: S.Boolean.pipe(S.annotateKey({ description: "Whether a take-back has put this record back" }))
  }).pipe(
    $I.annotate("ReplacedCopy", {
      description: "What one replace of an item put aside, kept so a take-back can put it back"
    })
  )
) {}
export declare namespace ReplacedCopy {
  /**
   * The `ReplacedCopy` shape as it is encoded.
   *
   * @see {@link ReplacedCopy} for the schema that checks fields such as `item` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly item: ItemInstance.Encoded
    readonly importId: string
    readonly confirm: ConfirmKey.Encoded
    readonly by: string
    readonly fields: Fields.Encoded
    readonly version: Version.Encoded
    readonly replacedBy: Version.Encoded
    readonly restored: boolean
  }
}

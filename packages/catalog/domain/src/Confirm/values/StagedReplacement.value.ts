/**
 * A replacement as the staged plan keeps it: what the person reviewed against, with the `Item` aggregate's version of
 * that item when the plan was staged. The one thing not to break: the version is captured once, at staging, and never
 * read again, so a batch that replaces the item names the version the person saw and an edit made since is refused,
 * not overwritten. It stays out of the confirm digest (`ConfirmReplacement` is what the screen was shown).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import type { RowId } from "@inventory/catalog-contract/values/RowId.id"

import { Version } from "../../Item/ItemText.schema.ts"
import { $I } from "../../internal/identity.ts"
import { ConfirmReplacement } from "./ConfirmReplacement.value.ts"

/**
 * A replacement in the staged plan, with the item's version when it was staged
 *
 * **Details**
 *
 * The row, the stored item and its legacy revision as {@link ConfirmReplacement} has them, and `version`: the id of the
 * change that made the item's record when the plan was staged, as the `Item` aggregate holds it. None when no `Item`
 * instance held the item then (an item stored only by the legacy path).
 *
 * @see {@link StagedReplacement.Encoded} for fields such as `row` and `itemId`
 * @category models
 */
export class StagedReplacement extends S.Opaque<StagedReplacement, { readonly brand: unique symbol }>()(
  S.Struct({
    ...ConfirmReplacement.fields,
    version: S.NullOr(Version).pipe(
      S.annotateKey({
        description:
          "The Item aggregate's version when the plan was staged; null for an item held only by the legacy path"
      }),
      S.decodeTo(Version.pipe(S.toType, S.Option), SchemaTransformation.optionFromNullOr()),
      S.withDecodingDefaultTypeKey(Effect.succeedNone)
    )
  }).pipe(
    $I.annotate("StagedReplacement", {
      description: "A replacement in the staged plan, with the item's version when it was staged"
    })
  )
) {}

export declare namespace StagedReplacement {
  /**
   * The `StagedReplacement` shape as it is encoded.
   *
   * @see {@link StagedReplacement} for the schema that checks fields such as `row` and `itemId`
   * @category models
   */
  export interface Encoded {
    readonly row: RowId.Encoded
    readonly itemId: string
    readonly revision: number
    readonly version?: Version.Encoded | null
  }
}

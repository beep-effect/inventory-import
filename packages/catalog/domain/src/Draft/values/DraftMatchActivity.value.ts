/**
 * The "Matched a column" Activity line `DraftRows` writes for a match, once its place has passed it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

/**
 * **Details**
 *
 * `id` is the line's own key, worked out from the import and the match's matching (`matchedLineId`) and written as a
 * UUID because Activity reads every line's id as one, so a store that is handed the line again writes it once.
 * `byName` is the matcher's name as the match recorded it at the press (the one `ImportReview.namesByChange` reads); none for a match recorded before names were, which the store then names
 * from the member record, or "A former member".
 *
 * @category models
 * @since 0.0.0
 */
export class DraftMatchActivity extends S.Opaque<DraftMatchActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.check(S.isUUID(4)).pipe(
      S.annotateKey({ description: "The line's key, worked out from the import and the match's matching, as a UUID" })
    ),
    by: S.String.pipe(S.annotateKey({ description: "The id of the member who matched the column" })),
    byName: S.String.pipe(
      S.annotateKey({ description: "The matcher's display name as the match recorded it at the press" }),
      S.OptionFromOptionalKey
    ),
    action: LiteralKit(["Matched a column"]).pipe(S.annotateKey({ description: "The title shown in Activity" })),
    detail: S.String.pipe(
      S.annotateKey({ description: "The field, its column and the file, and what the match took back" })
    )
  }).annotate({ description: "The Activity line for a match of a column to a field" })
) {}

/**
 * The encoded side of `DraftMatchActivity`.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftMatchActivity {
  export interface Encoded {
    readonly id: string
    readonly by: string
    readonly byName?: string
    readonly action: "Matched a column"
    readonly detail: string
  }
}

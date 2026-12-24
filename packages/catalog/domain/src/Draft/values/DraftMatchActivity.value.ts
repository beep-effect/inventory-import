/**
 * The "MatchedAColumn" Activity line `DraftRows` writes for a match, once its place has passed it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { absentAsNone } from "@beep/schema/Wire"

import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * The Activity line for a match of a column to a field
 *
 * **Details**
 *
 * `id` is the line's own key, worked out from the import and the match's matching (`matchedLineId`) and written as a
 * UUID because Activity reads every line's id as one, so a store that is handed the line again writes it once. `byName`
 * is the matcher's name as the match recorded it at the press (the one `ImportReview.namesByChange` reads); for a match
 * that recorded none, the member record's name when the line is written, or "A former member".
 *
 * @see {@link DraftMatchActivity.Encoded} for fields such as `fact` and `kind`
 * @category models
 */
export class DraftMatchActivity extends S.Opaque<DraftMatchActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    fact: ActivityFact.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    kind: S.tag("Match"),
    id: S.String.check(S.isUUID(4)).pipe(
      S.annotateKey({ description: "The line's key, worked out from the import and the match's matching, as a UUID" })
    ),
    by: S.String.pipe(S.annotateKey({ description: "The id of the member who matched the column" })),
    byName: S.NonEmptyString.pipe(
      S.annotateKey({
        description:
          'Who matched: the name the match recorded at the press; else the member record\'s when written, or "A former member"'
      })
    ),
    action: LiteralKit(["MatchedAColumn"]).pipe(S.annotateKey({ description: "The title shown in Activity" })),
    detail: S.String.pipe(
      S.annotateKey({ description: "The field, its column and the file, and what the match took back" })
    ),
    operator: DisplayName.pipe(
      absentAsNone({
        description: "The operator signed in as the member, left out when the member acted themselves"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("DraftMatchActivity", { description: "The Activity line for a match of a column to a field" }))
) {
  static readonly is = S.is(this)
}

export declare namespace DraftMatchActivity {
  /**
   * The `DraftMatchActivity` shape as it is encoded.
   *
   * @see {@link DraftMatchActivity} for the schema that checks fields such as `fact` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly fact?: ActivityFact.Encoded
    readonly kind: "Match"
    readonly id: string
    readonly by: string
    readonly byName: string
    readonly action: "MatchedAColumn"
    readonly detail: string
    readonly operator?: DisplayName.Encoded
  }
}

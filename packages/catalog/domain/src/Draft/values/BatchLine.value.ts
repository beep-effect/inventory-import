/**
 * A confirm's or take-back's line of Activity, as `ImportBatches` writes it, with the words of its title. The one thing
 * not to break: it is written once its event's batch is, under the name read from the member record then.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { absentAsNone } from "@beep/schema/Wire"

import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * The title of a confirm's or a take-back's line in Activity
 *
 * **Details**
 *
 * Each {@link BatchLine} that `ImportBatches` writes carries one of these titles.
 *
 * @see {@link BatchAction.Encoded} for the input alternatives `"ImportedItems"` and `"FinishedACutOffImport"`
 * @category models
 */
export const BatchAction = LiteralKit([
  "ImportedItems",
  "TookBackAnImport",
  "FinishedACutOffImport",
  "FinishedACutOffTakeBack"
]).pipe(
  $I.annotate("BatchAction", {
    description: "The title of a confirm's or a take-back's line in Activity"
  })
)
export type BatchAction = typeof BatchAction.Type
export declare namespace BatchAction {
  /**
   * The `BatchAction` shape as it is encoded.
   *
   * @see {@link BatchAction} for the schema that distinguishes the cases `"ImportedItems"` and `"FinishedACutOffImport"`
   * @category models
   */
  export type Encoded = "ImportedItems" | "TookBackAnImport" | "FinishedACutOffImport" | "FinishedACutOffTakeBack"
}

/**
 * One line of Activity for a confirm or a take-back
 *
 * **Details**
 *
 * One line of Activity a confirm or a take-back writes: today's `activity` row, with the press it says (`press`), so
 * Activity can leave out a line whose press today's tables refused.
 *
 * @see {@link BatchLine.Encoded} for fields such as `fact` and `id`
 * @category models
 */
export class BatchLine extends S.Opaque<BatchLine, { readonly brand: unique symbol }>()(
  S.Struct({
    fact: S.Union([
      ActivityFact.cases.Imported,
      ActivityFact.cases.TookBack,
      ActivityFact.cases.FinishedImport,
      ActivityFact.cases.FinishedTakeBack
    ]).pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    id: S.String.check(S.isUUID(4)).pipe(
      S.annotateKey({ description: "The line's id, worked out from the place of the event that wrote it, as a UUID" })
    ),
    organizationId: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The organization" })),
    by: S.String.pipe(S.annotateKey({ description: "The id of the member who acted" })),
    byName: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({
        description: 'Their name, as the member record held it when the batch was written, or "A former member"'
      })
    ),
    press: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({
        description:
          "The press the line says: the confirm's batch id, or the take-back's command id; Activity shows the line once today's tables hold that press"
      })
    ),
    action: BatchAction.pipe(S.annotateKey({ description: "The title shown in Activity" })),
    detail: S.String.pipe(S.annotateKey({ description: "What was done, counted from what is stored" })),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When what it says was stored" })),
    operator: DisplayName.pipe(
      absentAsNone({
        description: "The operator signed in as the member, left out when the member acted themselves"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("BatchLine", { description: "One line of Activity for a confirm or a take-back" }))
) {}
export declare namespace BatchLine {
  /**
   * The `BatchLine` shape as it is encoded.
   *
   * @see {@link BatchLine} for the schema that checks fields such as `fact` and `id`
   * @category models
   */
  export interface Encoded {
    readonly fact?: Extract<
      ActivityFact.Encoded,
      { readonly _tag: "Imported" | "TookBack" | "FinishedImport" | "FinishedTakeBack" }
    >
    readonly id: string
    readonly organizationId: string
    readonly by: string
    readonly byName: string
    readonly press: string
    readonly action: BatchAction.Encoded
    readonly detail: string
    readonly at: DateTime.Utc
    readonly operator?: DisplayName.Encoded
  }
}

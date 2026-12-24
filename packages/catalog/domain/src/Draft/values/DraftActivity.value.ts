/**
 * The Activity line written when an import is reopened or removed.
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
 * The Activity line for reopening or removing an import
 *
 * **Details**
 *
 * The member and the words recorded when an import is reopened or removed.
 *
 * @see {@link DraftActivity.Encoded} for fields such as `fact` and `kind`
 * @category models
 */
export class DraftActivity extends S.Opaque<DraftActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    fact: ActivityFact.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    kind: S.tag("Import"),
    by: S.String.pipe(S.annotateKey({ description: "The id of the member who reopened or removed the import" })),
    action: LiteralKit(["ReopenedAnImport", "RemovedAnImport"]).pipe(
      S.annotateKey({ description: "The title shown in Activity" })
    ),
    detail: S.String.pipe(S.annotateKey({ description: "The file and what happened to it, as shown in Activity" })),
    operator: DisplayName.pipe(
      absentAsNone({
        description: "The operator signed in as the member, left out when the member acted themselves"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("DraftActivity", { description: "The Activity line for reopening or removing an import" }))
) {}

export declare namespace DraftActivity {
  /**
   * The `DraftActivity` shape as it is encoded.
   *
   * @see {@link DraftActivity} for the schema that checks fields such as `fact` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly fact?: ActivityFact.Encoded
    readonly kind: "Import"
    readonly by: string
    readonly action: "ReopenedAnImport" | "RemovedAnImport"
    readonly detail: string
    readonly operator?: DisplayName.Encoded
  }
}

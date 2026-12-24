/**
 * The Activity line staging writes beside the draft's start. The one thing not to break: it names the member by id;
 * the adapter looks up the member's name when it writes the line.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { absentAsNone } from "@beep/schema/Wire"

import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"

/**
 * The Activity line for a staged upload
 *
 * **Details**
 *
 * The line written when the file is staged. The adapter looks up the member's name when writing it.
 *
 * @see {@link DraftUploadActivity.Encoded} for fields such as `fact` and `kind`
 * @category models
 */
export class DraftUploadActivity extends S.Opaque<DraftUploadActivity, { readonly brand: unique symbol }>()(
  S.Struct({
    fact: ActivityFact.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    kind: S.tag("Upload"),
    by: S.String.pipe(S.annotateKey({ description: "The member who staged the file" })),
    action: S.Literal("UploadedAFile").pipe(S.annotateKey({ description: "The title shown in Activity" })),
    detail: S.String.pipe(S.annotateKey({ description: "The staged file name and row count shown in Activity" })),
    operator: DisplayName.pipe(
      absentAsNone({
        description: "The operator signed in as the member, left out when the member acted themselves"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("DraftUploadActivity", { description: "The Activity line for a staged upload" }))
) {}
export declare namespace DraftUploadActivity {
  /**
   * The `DraftUploadActivity` shape as it is encoded.
   *
   * @see {@link DraftUploadActivity} for the schema that checks fields such as `fact` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly fact?: ActivityFact.Encoded
    readonly kind: "Upload"
    readonly by: string
    readonly action: "UploadedAFile"
    readonly detail: string
    readonly operator?: DisplayName.Encoded
  }
}

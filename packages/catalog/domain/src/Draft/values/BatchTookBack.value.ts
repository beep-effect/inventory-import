/**
 * `ImportTakenBack` as `ImportBatchStore` writes it: who took the import back and when, with no count. The one thing not
 * to break: it carries the place of its event, so a write handed twice is written once (decision 18).
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { absentAsNone } from "@beep/schema/Wire"

import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { InputPlace } from "./InputPlace.value.ts"

/**
 * Which take-back of an import, and who took it back: the change it was recorded at, the member's id, and their name
 * as the member record holds it now. A take-back recorded and its items walked both carry these fields.
 *
 * @category models
 */
export const takenBackBy = () => ({
  change: Change.pipe(S.annotateKey({ description: "The change of the import the take-back was recorded at" })),
  by: S.String.pipe(S.annotateKey({ description: "The id of the member who took it back" })),
  byName: S.String.check(S.isMinLength(1)).pipe(
    S.annotateKey({
      description: 'Their name, read from the member record now; "A former member" once there is none'
    })
  )
})

/**
 * A take-back recorded: who and when, with no count
 *
 * **Details**
 *
 * `ImportTakenBack` as the store writes it: every confirm of the import in force marked taken back, by whom and
 * when, with no count until the items' process has stored what it did.
 *
 * @see {@link BatchTookBack.Encoded} for fields such as `place` and `importId`
 * @category models
 */
export class BatchTookBack extends S.Opaque<BatchTookBack, { readonly brand: unique symbol }>()(
  S.Struct({
    place: InputPlace,
    importId: ImportKey.pipe(S.annotateKey({ description: "The import taken back" })),
    takeBack: S.String.check(S.isMinLength(1)).pipe(S.annotateKey({ description: "The take-back's command id" })),
    ...takenBackBy(),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the take-back was recorded" })),
    operator: DisplayName.pipe(
      absentAsNone({
        description: "The operator signed in as the member, left out when the member acted themselves"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("BatchTookBack", { description: "A take-back recorded: who and when, with no count" }))
) {}
export declare namespace BatchTookBack {
  /**
   * The `BatchTookBack` shape as it is encoded.
   *
   * @see {@link BatchTookBack} for the schema that checks fields such as `place` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly place: InputPlace.Encoded
    readonly importId: string
    readonly takeBack: string
    readonly change: Change.Encoded
    readonly by: string
    readonly byName: string
    readonly at: DateTime.Utc
    readonly operator?: DisplayName.Encoded
  }
}

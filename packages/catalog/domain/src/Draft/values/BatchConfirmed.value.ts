/**
 * `ImportConfirmed` as `ImportBatchStore` writes it: the confirm, as writing, with no count. The one thing not to break:
 * it carries no count, and the place of its event, so a write handed twice is written once (decision 18).
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { absentAsNone } from "@beep/schema/Wire"

import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { InputPlace } from "./InputPlace.value.ts"

const organizationId = S.String.check(S.isMinLength(1)).pipe(
  S.annotateKey({ description: "The organization of the import, from its staging" })
)
const plan = S.String.check(S.isMinLength(1)).pipe(
  S.annotateKey({ description: "The confirm's command id: the key its plan was staged under" })
)

/**
 * A confirm recorded: written as writing, with no count
 *
 * **Details**
 *
 * `ImportConfirmed` as the store writes it: the confirm, as writing, with no count.
 *
 * @see {@link BatchConfirmed.Encoded} for fields such as `place` and `importId`
 * @category models
 */
export class BatchConfirmed extends S.Opaque<BatchConfirmed, { readonly brand: unique symbol }>()(
  S.Struct({
    place: InputPlace,
    importId: ImportKey.pipe(S.annotateKey({ description: "The import confirmed" })),
    organizationId,
    plan,
    by: S.String.pipe(S.annotateKey({ description: "The id of the member who confirmed" })),
    byName: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({
        description: 'Their name, read from the member record now; "A former member" once there is none'
      })
    ),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the confirm was recorded" })),
    operator: DisplayName.pipe(
      absentAsNone({
        description: "The operator signed in as the member, left out when the member acted themselves"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("BatchConfirmed", { description: "A confirm recorded: written as writing, with no count" }))
) {}
export declare namespace BatchConfirmed {
  /**
   * The `BatchConfirmed` shape as it is encoded.
   *
   * @see {@link BatchConfirmed} for the schema that checks fields such as `place` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly place: InputPlace.Encoded
    readonly importId: string
    readonly organizationId: string
    readonly plan: string
    readonly by: string
    readonly byName: string
    readonly at: DateTime.Utc
    readonly operator?: DisplayName.Encoded
  }
}

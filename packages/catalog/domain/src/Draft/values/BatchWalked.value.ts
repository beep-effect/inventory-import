/**
 * `ItemsTakenBack` as `ImportBatchStore` writes it: what the walk of a take-back's items did, which the take-back's
 * counts, its rows' outcomes and its line come from. The one thing not to break: it carries the place of its event, so
 * a write handed twice is written once (decision 18), and the time its walk was recorded, which the line is stamped
 * with, never the press's.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as S from "effect/Schema"

import { TakeBackWalk } from "../../Import/values/TakeBackWalk.value.ts"
import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { InputPlace } from "./InputPlace.value.ts"

/**
 * A take-back's items walked: its counts, its rows' outcomes and its line
 *
 * **Details**
 *
 * `change` names the take-back walked, as `BatchTookBack` recorded it; `by` is who took the import back and `byName`
 * their name as the member record holds it now ("A former member" once there is none); `at` is when the walk was
 * recorded.
 *
 * @category models
 */
export class BatchWalked extends S.Opaque<BatchWalked, { readonly brand: unique symbol }>()(
  S.Struct({
    place: InputPlace,
    importId: ImportKey.pipe(S.annotateKey({ description: "The import taken back" })),
    change: Change.pipe(S.annotateKey({ description: "The change of the import the take-back was recorded at" })),
    by: S.String.pipe(S.annotateKey({ description: "The id of the member who took it back" })),
    byName: S.String.check(S.isMinLength(1)).pipe(
      S.annotateKey({
        description: 'Their name, read from the member record now; "A former member" once there is none'
      })
    ),
    at: S.DateTimeUtc.pipe(S.annotateKey({ description: "When the walk of the take-back's items was recorded" })),
    walk: TakeBackWalk.annotateKey({ description: "What the walk removed, put back and kept, and each kept row" })
  }).pipe(
    $I.annotate("BatchWalked", {
      description: "A take-back's items walked: its counts, its rows' outcomes and its line"
    })
  )
) {}
export declare namespace BatchWalked {
  /**
   * The `BatchWalked` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly place: InputPlace.Encoded
    readonly importId: string
    readonly change: Change.Encoded
    readonly by: string
    readonly byName: string
    readonly at: DateTime.Utc
    readonly walk: TakeBackWalk.Encoded
  }
}

/**
 * One line of the work list beside the table. Its identity is the one it had in `internal/draft/lines.ts`,
 * `@beep/inventory/review/workList/WorkItem`.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { ProblemKind } from "../../Region/values/ProblemKind.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * One problem kind and its work remaining
 *
 * **Details**
 *
 * One line of the work list: a problem kind, how many of its rows still need the person, and whether it is done.
 *
 * @category models
 */
export class WorkItem extends S.Opaque<WorkItem, { readonly brand: unique symbol }>()(
  S.Struct({ kind: ProblemKind, left: S.Natural, done: S.Boolean }).pipe(
    $I.annotate("WorkItem", { description: "One problem kind and its work remaining" })
  )
) {}
export declare namespace WorkItem {
  /**
   * `WorkItem` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly kind: ProblemKind.Encoded
    readonly left: number
    readonly done: boolean
  }
}

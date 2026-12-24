/**
 * Describes one problem kind and the work remaining for it in the list beside the table.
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
 * @see {@link WorkItem.Encoded} for fields such as `kind` and `left`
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
   * @see {@link WorkItem} for the schema that checks fields such as `kind` and `left`
   * @category models
   */
  export interface Encoded {
    readonly kind: ProblemKind.Encoded
    readonly left: number
    readonly done: boolean
  }
}

/**
 * An event of the import that only a decision records, and what it makes of an import.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { Change, RedoneChange } from "../../values/Change.value.ts"
import { Label } from "../../values/Label.value.ts"
import { Step } from "../../values/Step.value.ts"
import * as ImportState from "../Import.state.ts"

/**
 * One act on a group of rows, or its undo, was taken: how many rows, who acted, which group is last in force
 *
 * **Details**
 *
 * One act on a group of rows, or its undo, numbered by its import and recorded by the decision that also records the
 * group: how many rows it is of, and who acted. `top` is the last act on a group still in force after this one: itself
 * when it decides a group, the one that was under it when it takes one back (0 for none).
 *
 * @see {@link Event.Encoded} for fields such as `_tag` and `change`
 * @category models
 */
export class Event extends Domain.Event(
  "GroupCounted",
  {
    change: Change,
    step: Step,
    rows: S.Natural,
    label: Label,
    by: S.String,
    top: Change,
    redoes: RedoneChange
  },
  $I.named("GroupCounted", {
    description:
      "One act on a group of rows, or its undo, was taken: how many rows, who acted, which group is last in force"
  })
) {
  static readonly is = S.is(this)
}

export declare namespace Event {
  /**
   * The `Event` shape as it is encoded.
   *
   * @see {@link Event} for the schema that checks fields such as `_tag` and `change`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GroupCounted"
    readonly change: number
    readonly step: string
    readonly rows: number
    readonly label: string
    readonly by: string
    readonly top: number
    readonly redoes?: number | undefined
  }
}

/**
 * Makes the act an open import's last group act and its change number, and `top` the last group still in force; any
 * other state is left as it was.
 *
 * **Example** (Count an act on a group)
 *
 * ```ts
 * import * as GroupCounted from "@inventory/catalog-domain/Import/events/GroupCounted.event"
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 *
 * const before = ImportState.Open.make({ organizationId: "org-1", rows: 40, columns: "sku=A", changes: 1 })
 * const group = GroupCounted.Event.make({
 *   change: 2,
 *   step: "press-2",
 *   rows: 40,
 *   label: "Skip 40 rows",
 *   by: "member-1",
 *   top: 2
 * })
 * const after = GroupCounted.evolve(before, group)
 *
 * if (ImportState.guards.Open(after)) {
 *   after.lastGroup // => 2
 *   after.topGroup // => 2
 * }
 * ```
 *
 * @category combinators
 */
export const evolve = ImportState.whileOpen((s, e: Event): ImportState.State =>
  ImportState.Open.make(Struct.assign(s, { changes: e.change, lastGroup: e.change, topGroup: e.top }))
)

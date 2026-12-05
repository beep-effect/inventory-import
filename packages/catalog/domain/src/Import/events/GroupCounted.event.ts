/**
 * An event of the import that only a decision records, and what it makes of an import.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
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
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record the group in force)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/GroupCounted.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const event = Event.make({change: 3, step: "s-3", rows: 2, label: "Fill brand", by: "ana", top: 3})
   * const after = evolve(event)(before)
   *
   * ImportState.guards.Open(after) && after.topGroup // => 3
   * ```
   */
  (e: Event): (s: ImportState.State) => ImportState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record the group in force)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/GroupCounted.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const event = Event.make({change: 3, step: "s-3", rows: 2, label: "Fill brand", by: "ana", top: 3})
   * const after = evolve(before, event)
   *
   * ImportState.guards.Open(after) && after.topGroup // => 3
   * ```
   */
  (s: ImportState.State, e: Event): ImportState.State
} = dual(2, (s: ImportState.State, e: Event): ImportState.State =>
  ImportState.guards.Open(s)
    ? ImportState.Open.make(Struct.assign(s, { changes: e.change, lastGroup: e.change, topGroup: e.top }))
    : s
)

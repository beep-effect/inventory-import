/**
 * The walk of a take-back's items is done, and what it did.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import * as ImportState from "../Import.state.ts"
import { TakeBackWalk } from "../values/TakeBackWalk.value.ts"

/**
 * A take-back's items were walked: what was removed, put back and kept
 *
 * **Details**
 *
 * The walk of the take-back numbered `takeBack` went through every item its confirms created and replaced: what it
 * removed, put back and kept, and the row of each one it kept. It names no change of its own, so no screen that has
 * every change is left behind by it.
 *
 * `by` is the member who took the import back: the walk acts as them. Named `ItemsTakenBack` as `ItemsWritten` is
 * named: the confirm's items written, the take-back's items taken back.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ItemsTakenBack",
  {
    takeBack: Change.annotateKey({ description: "The change of the take-back whose items were walked" }),
    ...TakeBackWalk.fields,
    by: S.String.annotateKey({ description: "The member who took the import back, as whom the walk acted" })
  },
  $I.named("ItemsTakenBack", { description: "A take-back's items were walked: what was removed, put back and kept" })
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

export declare namespace Event {
  /**
   * The `Event` shape as it is encoded.
   *
   * @category models
   */
  export interface Encoded extends TakeBackWalk.Encoded {
    readonly _tag: "ItemsTakenBack"
    readonly takeBack: Change.Encoded
    readonly by: string
  }
}

/**
 * Marks the take-back's walk recorded, without numbering a change, and sets the import's counts to what the walk did.
 *
 * **Details**
 *
 * A taken-back import holds what the walk removed and kept, and what it kept stays in force. An import opened again
 * with no confirm since holds what the walk kept in force. An import confirmed again since only marks the walk
 * recorded: its count in force now holds that confirm's items too, and stays as it is (that case needs a confirm sent
 * while the walk runs). Any other state is left as it was.
 *
 * **Example** (The walk kept one more item than the press counted)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
 *
 * const takenBack = ImportState.TakenBack.make({
 *   organizationId: "org-1",
 *   rows: 3,
 *   confirms: 1,
 *   matching: 0,
 *   columns: "sku=A",
 *   changes: 2,
 *   confirmedAt: 0,
 *   confirmedPlan: O.none(),
 *   writtenAt: 0,
 *   tookBackAt: 2,
 *   walkedAt: 0,
 *   inForce: 0,
 *   replaced: 0,
 *   standing: 0,
 *   lastGroup: 0,
 *   topGroup: 0,
 *   removed: 3,
 *   kept: 0
 * })
 * const after = ItemsTakenBack.evolve(
 *   takenBack,
 *   ItemsTakenBack.Event.make({
 *     takeBack: 2,
 *     removed: 2,
 *     restored: 0,
 *     kept: 1,
 *     keptReplaced: 0,
 *     keptRows: [],
 *     by: "member-1"
 *   })
 * )
 *
 * if (ImportState.guards.TakenBack(after)) {
 *   after.removed // => 2
 *   after.kept // => 1
 *   after.inForce // => 1
 *   after.walkedAt // => 2
 * }
 * ```
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Stamp the completed take-back walk)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const event = Event.make({takeBack: 5, removed: 1, restored: 0, kept: 1, keptReplaced: 0, keptRows: [], by: "ana"})
   * const after = evolve(event)(before)
   *
   * ImportState.guards.Open(after) && after.walkedAt // => 5
   * ```
   */
  (e: Event): (s: ImportState.State) => ImportState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Stamp the completed take-back walk)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   *
   * const before = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const event = Event.make({takeBack: 5, removed: 1, restored: 0, kept: 1, keptReplaced: 0, keptRows: [], by: "ana"})
   * const after = evolve(before, event)
   *
   * ImportState.guards.Open(after) && after.walkedAt // => 5
   * ```
   */
  (s: ImportState.State, e: Event): ImportState.State
} = dual(2, (s: ImportState.State, e: Event): ImportState.State =>
  ImportState.guards.TakenBack(s)
    ? ImportState.TakenBack.make(
        Struct.assign(s, {
          walkedAt: e.takeBack,
          removed: e.removed,
          kept: e.kept,
          inForce: e.kept
        })
      )
    : ImportState.guards.Open(s)
      ? ImportState.Open.make(
          Struct.assign(s, { walkedAt: e.takeBack, inForce: s.confirmedAt === 0 ? e.kept : s.inForce })
        )
      : ImportState.guards.Imported(s)
        ? ImportState.Imported.make(Struct.assign(s, { walkedAt: e.takeBack }))
        : s
)

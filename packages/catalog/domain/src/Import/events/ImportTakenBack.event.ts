/**
 * One event of the import, and what it makes of an import.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import * as ImportState from "../Import.state.ts"

/**
 * The import was taken back: what was removed, put back and kept
 *
 * **Details**
 *
 * The import was taken back. Of the items its confirms created: how many were removed, and kept because someone changed
 * them. Of the replacements they made (a count of replacements, as the confirms said them, not of items): how many were
 * put back, and kept for the same reason. These are the counts read at the press: what the take-back's walk of the
 * items then did is `ItemsTakenBack`.
 *
 * `since` is the change of the take-back before this one, 0 when there was none: the confirms this take-back reverses
 * are the ones made after it, and its walk reads only their replacements. It is an optional key on the wire (decision
 * 35), read as 0 on an event stored before it.
 *
 * @category models
 */
export class Event extends Domain.Event(
  "ImportTakenBack",
  {
    change: Change,
    removed: S.Natural,
    kept: S.Natural,
    restored: S.Natural,
    keptReplaced: S.Natural,
    by: S.String,
    since: Change.pipe(
      S.annotateKey({ description: "The change of the take-back before this one; 0 when there was none" }),
      S.withConstructorDefault(Effect.succeed(0)),
      S.withDecodingDefaultTypeKey(Effect.succeed(0))
    )
  },
  $I.named("ImportTakenBack", { description: "The import was taken back: what was removed, put back and kept" })
) {
  static readonly is = S.is(this)
}

/**
 * Takes back what a confirmed or reopened import has in force: nothing stands after, and what is in force is what was
 * kept. Any other state is left as it was.
 *
 * **Details**
 *
 * Taken back from its result, an import says so: it becomes `TakenBack` with what was removed and kept. Taken back
 * while it is open again, it stays open.
 *
 * **Example** (Take back a confirmed import)
 *
 * ```ts
 * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
 * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
 * import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
 *
 * const confirmed = ImportConfirmed.evolve(
 *   ImportState.Open.make({ organizationId: "org-1", rows: 3, columns: "sku=A" }),
 *   ImportConfirmed.Event.make({ change: 1, plan: "confirm-1", created: 3, updated: 0, already: 0, notImported: 0, by: "member-1" })
 * )
 * const takeBack = ImportTakenBack.Event.make({
 *   change: 2,
 *   removed: 2,
 *   kept: 1,
 *   restored: 0,
 *   keptReplaced: 0,
 *   by: "member-1"
 * })
 * const after = ImportTakenBack.evolve(confirmed, takeBack)
 *
 * if (ImportState.guards.TakenBack(after)) {
 *   after.removed // => 2
 *   after.inForce // => 1
 *   after.standing // => 0
 * }
 * ```
 *
 * @category combinators
 */
export const evolve: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Record the removal of a confirmed import’s items)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
   *
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const before = ImportConfirmed.evolve(open, ImportConfirmed.Event.make({
   *   change: 4, plan: "plan-1", created: 2, updated: 0, already: 0, notImported: 0, by: "ana"
   * }))
   * const event = Event.make({change: 5, removed: 2, kept: 0, restored: 0, keptReplaced: 0, by: "ana"})
   * const after = evolve(event)(before)
   *
   * ImportState.guards.TakenBack(after) && after.removed // => 2
   * ImportState.guards.TakenBack(after) && after.inForce // => 0
   * ```
   */
  (e: Event): (s: ImportState.State) => ImportState.State
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Record the removal of a confirmed import’s items)
   *
   * ```ts
   * import { Event, evolve } from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
   * import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
   * import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
   *
   * const open = ImportState.Open.make({ organizationId: "org-1", rows: 2, columns: "{}" })
   * const before = ImportConfirmed.evolve(open, ImportConfirmed.Event.make({
   *   change: 4, plan: "plan-1", created: 2, updated: 0, already: 0, notImported: 0, by: "ana"
   * }))
   * const event = Event.make({change: 5, removed: 2, kept: 0, restored: 0, keptReplaced: 0, by: "ana"})
   * const after = evolve(before, event)
   *
   * ImportState.guards.TakenBack(after) && after.removed // => 2
   * ImportState.guards.TakenBack(after) && after.inForce // => 0
   * ```
   */
  (s: ImportState.State, e: Event): ImportState.State
} = dual(2, (s: ImportState.State, e: Event): ImportState.State =>
  ImportState.guards.Open(s)
    ? ImportState.Open.make(
        Struct.assign(s, {
          changes: e.change,
          confirmedAt: 0,
          confirmedPlan: O.none(),
          writtenAt: 0,
          tookBackAt: e.change,
          pendingCreates: 0,
          pendingUpdates: 0,
          inForce: e.kept,
          replaced: 0,
          standing: 0
        })
      )
    : ImportState.guards.Imported(s)
      ? ImportState.TakenBack.make({
          organizationId: s.organizationId,
          planHistory: s.planHistory,
          rows: s.rows,
          confirms: s.confirms,
          matching: s.matching,
          columns: s.columns,
          changes: e.change,
          confirmedAt: 0,
          confirmedPlan: O.none(),
          writtenAt: 0,
          tookBackAt: e.change,
          walkedAt: s.walkedAt,
          inForce: e.kept,
          replaced: 0,
          standing: 0,
          lastGroup: s.lastGroup,
          topGroup: s.topGroup,
          removed: e.removed,
          kept: e.kept
        })
      : s
)

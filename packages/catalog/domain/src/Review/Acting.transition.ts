/**
 * The rules every act of the review keeps, whichever of its four decisions takes it: on a row (`Deciding`, `Undoing`)
 * or on a group (`DecidingGroup`, `UndoingGroup`). Each decision's own file names them under its own rules, and the
 * lock keeps that name's text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { CurrentActor } from "../Actor/Actor.context.ts"
import * as GroupState from "../Group/Group.state.ts"
import * as ImportState from "../Import/Import.state.ts"
import type * as ActCounted from "../Import/events/ActCounted.event.ts"
import { ImportEvent } from "../Import/events/ImportEvent.union.ts"
import * as RowState from "../Row/Row.state.ts"

/** What a step reads of the import, before it and after it. */
type OnTheImport = {
  readonly before: { readonly life: ImportState.State }
  readonly after: { readonly life: ImportState.State }
}
/** What a step on a row leaves: the row afterwards, and the events it recorded. */
type OnARow = { readonly after: { readonly row: RowState.State }; readonly events: ReadonlyArray<unknown> }
/** A rule that asks who is acting. */
type Asked<T> = (transition: T) => Effect.Effect<boolean, never, CurrentActor>

/**
 * The act is one change of the import: the import was open, stays open, and counts one change more.
 *
 * @category predicates
 */
export const isOneChangeMore = ({ before, after }: OnTheImport): boolean =>
  ImportState.guards.Open(before.life)
  && ImportState.guards.Open(after.life)
  && after.life.changes === before.life.changes + 1

/**
 * The import holds the act as its last act on a group: `lastGroup` is the change it counted last.
 *
 * @category predicates
 */
export const isTheLastGroupAct = ({ after }: Pick<OnTheImport, "after">): boolean =>
  !ImportState.guards.Open(after.life) || after.life.lastGroup === after.life.changes

/**
 * A rule of what the import's event says of the decision a row holds after the step.
 *
 * **Details**
 *
 * `says` reads each `ActCounted` event the step recorded beside the decision the row holds afterwards. A step that
 * leaves the row with no decision, or records no such event, keeps the rule.
 *
 * @category constructors
 */
export const theImportsEventSays =
  (says: (event: ActCounted.Event, holds: RowState.Decided) => boolean) =>
  ({ after, events }: OnARow): boolean =>
    A.every(
      events,
      (e) => !ImportEvent.guards.ActCounted(e) || !RowState.guards.Decided(after.row) || says(e, after.row)
    )

/**
 * The import's event says whose the decision the row now holds is.
 *
 * @category predicates
 */
export const theImportsEventSaysWhose = theImportsEventSays((event, holds) => event.by === holds.by)

/**
 * The import's event says the text of the decision the row now holds.
 *
 * @category predicates
 */
export const theImportsEventSaysItsText = theImportsEventSays((event, holds) => event.flags === holds.flags)

/**
 * A rule that the import's event names who acted: the member who sent the act.
 *
 * **Details**
 *
 * `span` is the name of the decision's own rule, as the trace shows it.
 *
 * @category constructors
 */
export const theImportsEventSaysWhoActed = <T extends { readonly events: ReadonlyArray<unknown> }>(
  span: string
): Asked<T> =>
  Effect.fn(span)(function* ({ events }: T): Effect.fn.Return<boolean, never, CurrentActor> {
    const actor = yield* CurrentActor
    return A.every(events, (e) => !ImportEvent.guards.ActCounted(e) || e.actor === actor.memberId)
  })

/**
 * A rule that once an act has reached a row or a group, only a member of its organization changes it.
 *
 * **Details**
 *
 * `span` is the name of the decision's own rule, as the trace shows it; `changed` picks, from the step, the row or the
 * group as it was before the act.
 *
 * @category constructors
 */
export const onlyItsOwnOrganization = <T>({
  span,
  changed
}: {
  readonly span: string
  readonly changed: (transition: T) => RowState.State | GroupState.State
}): Asked<T> =>
  Effect.fn(span)(function* (transition: T): Effect.fn.Return<boolean, never, CurrentActor> {
    const part = changed(transition)
    if (RowState.guards.Untouched(part) || GroupState.guards.Untouched(part)) return true
    const actor = yield* CurrentActor
    return actor.organizationId === part.organizationId
  })

/**
 * A rule that a viewer changes nothing: the member who acts is not a viewer.
 *
 * **Details**
 *
 * `span` is the name of the decision's own rule, as the trace shows it.
 *
 * @category constructors
 */
export const aViewerChangesNothing = <T>(span: string): Asked<T> =>
  Effect.fn(span)(function* (): Effect.fn.Return<boolean, never, CurrentActor> {
    const actor = yield* CurrentActor
    return actor.role !== "viewer"
  })

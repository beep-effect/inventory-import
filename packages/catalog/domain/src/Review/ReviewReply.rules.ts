/**
 * The change number returned after a row or group decision.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as S from "effect/Schema"

import type * as GroupState from "../Group/Group.state.ts"
import type * as GroupDecided from "../Group/events/GroupDecided.event.ts"
import type * as GroupUndone from "../Group/events/GroupUndone.event.ts"
import type * as ImportState from "../Import/Import.state.ts"
import * as ActCounted from "../Import/events/ActCounted.event.ts"
import * as GroupCounted from "../Import/events/GroupCounted.event.ts"
import type * as RowState from "../Row/Row.state.ts"
import type * as RowDecided from "../Row/events/RowDecided.event.ts"
import type * as StepUndone from "../Row/events/StepUndone.event.ts"
import type { Change } from "../values/Change.value.ts"

type Reply<State, Event> = {
  (events: ReadonlyArray<Event>): (states: State) => { readonly change: Change }
  (states: State, events: ReadonlyArray<Event>): { readonly change: Change }
}

const replyWithChange = <State, Event>(
  isCounted: (event: Event) => event is Event & { readonly change: Change }
): Reply<State, Event> =>
  dual(2, (_: State, events: ReadonlyArray<Event>) => ({
    change: A.reduce(events, 0, (change, event) => (isCounted(event) ? event.change : change))
  }))

/**
 * Read the change the import counted for a row act. Zero means it recorded nothing.
 *
 * @category getters
 */
export const replyToRow = replyWithChange<
  { readonly life: ImportState.State; readonly row: RowState.State },
  RowDecided.Event | StepUndone.Event | ActCounted.Event
>(S.is(ActCounted.Event))

/**
 * Read the change the import counted for a group act. Zero means it recorded nothing.
 *
 * @category getters
 */
export const replyToGroup = replyWithChange<
  { readonly life: ImportState.State; readonly group: GroupState.State },
  GroupDecided.Event | GroupUndone.Event | GroupCounted.Event
>(S.is(GroupCounted.Event))

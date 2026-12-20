/**
 * The rules of every step of an item: what a command may make of the state before it. Each is one comparison the
 * prover reads, and the lock keeps its text. A step that records nothing (a second create, a restore or a removal of
 * an item that is not stored or was changed since, an edit that says what the item already says) is a step too, and
 * every rule holds of it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { CurrentActor } from "../Actor/Actor.context.ts"
import * as ItemState from "./Item.state.ts"
import { canMergeItemValues, mergeItemValues, sameItemValues } from "./ItemEdit.rules.ts"
import type * as EditItem from "./commands/EditItem.command.ts"
import { ItemCommand } from "./commands/ItemCommand.union.ts"
import { ItemEvent } from "./events/ItemEvent.union.ts"

/** One step of an item: the states around a command, and the events it recorded. */
type Transition = {
  readonly before: ItemState.State
  readonly after: ItemState.State
  readonly command: ItemCommand
  readonly events: ReadonlyArray<ItemEvent>
}
/** A rule of every step, answered from the step alone. */
type Rule = (transition: Transition) => boolean
/** A rule of every step that asks who is acting. */
type Asked = (transition: Transition) => Effect.Effect<boolean, never, CurrentActor>

/**
 * A second import of the same file adds nothing: a create of a stored item leaves it as it was.
 *
 * @category properties
 */
export const ASecondCreateChangesNothing: Rule = ({ before, after, command }) =>
  !ItemCommand.guards.CreateItem(command)
  || !ItemState.guards.Stored(before)
  || (ItemState.guards.Stored(after)
    && after.organizationId === before.organizationId
    && after.createdBy === before.createdBy
    && after.fields === before.fields
    && after.version === before.version)

/**
 * A replace changes only a stored item, only on the version it names, and to exactly the record and version it
 * brings.
 *
 * @category predicates
 */
export const AReplaceIsOnlyOfAStoredItemOnTheVersionItNames: Rule = ({ before, after, command }) =>
  !ItemCommand.guards.ReplaceItem(command)
  || (ItemState.guards.Stored(before)
    ? ItemState.guards.Stored(after)
      && ((after.fields === before.fields && after.version === before.version)
        || (before.version === command.expect && after.fields === command.fields && after.version === command.version))
    : after.status === before.status)

/**
 * A replace keeps what it put aside: its event carries the record and the version the item held before it, which
 * is what a take-back of the replace puts back.
 *
 * @category predicates
 */
export const AReplaceKeepsWhatItPutAside: Rule = ({ before, events }) =>
  A.every(
    events,
    (e) =>
      !ItemEvent.guards.ItemReplaced(e)
      || (ItemState.guards.Stored(before) && e.was === before.fields && e.wasVersion === before.version)
  )

/**
 * A take-back restores only an item unchanged since its replace, and puts back exactly the record and version named.
 *
 * @category predicates
 */
export const ARestoreIsOnlyOfAnUnchangedItemAndExact: Rule = ({ before, after, command }) =>
  !ItemCommand.guards.RestoreItem(command)
  || (ItemState.guards.Stored(before)
    ? ItemState.guards.Stored(after)
      && ((after.fields === before.fields && after.version === before.version)
        || (before.version === command.after && after.fields === command.fields && after.version === command.version))
    : after.status === before.status)

/**
 * An edit changes only a stored item and leaves it stored, and gives it a new version only on the version it names,
 * and then the version its event records: an edit never writes over a change the person did not see.
 *
 * @category predicates
 */
export const AnEditIsOnlyOfAStoredItemOnTheVersionItNames: Rule = ({ before, after, command, events }) =>
  !ItemCommand.guards.EditItem(command)
  || (ItemState.guards.Stored(before)
    ? ItemState.State.isAnyOf(["Stored"])(after)
      && (A.isReadonlyArrayEmpty(events)
        ? after.version === before.version
        : before.version === command.expect
          && A.every(events, (event) => ItemEvent.guards.ItemEdited(event) && after.version === event.version))
    : after.status === before.status)

// The merged record is opaque to the solver. Ask only for the state tag after an edit.
const holdsEdit = ({
  before,
  after,
  command
}: {
  readonly before: ItemState.Stored
  readonly after: ItemState.Stored
  readonly command: EditItem.Command
}): boolean => {
  const unchanged = () => after.fields === before.fields && after.aisle === before.aisle
  const input = { fields: before.fields, values: command.values }
  if (before.version !== command.expect || (before.aisle === command.aisle && sameItemValues(input))) return unchanged()
  return canMergeItemValues(input)
    ? after.fields === mergeItemValues(input) && after.aisle === command.aisle
    : unchanged()
}

/**
 * A fresh edit applies the editable values and aisle together. A conflict or retry keeps both as they were.
 *
 * @category predicates
 */
export const AnEditHoldsWhatItSaysOnlyOnTheVersionItNames: Rule = ({ before, after, command }) =>
  !ItemCommand.guards.EditItem(command)
  || !ItemState.guards.Stored(before)
  || !ItemState.State.isAnyOf(["Stored"])(after)
  || holdsEdit({ before, after, command })

/**
 * The same edit sent again writes nothing: an edit that says what the item already says records no event.
 *
 * @category predicates
 */
export const AnEditThatChangesNothingRecordsNothing: Rule = ({ before, command, events }) =>
  !ItemCommand.guards.EditItem(command)
  || !ItemState.guards.Stored(before)
  || before.aisle !== command.aisle
  || !sameItemValues({ fields: before.fields, values: command.values })
  || A.isReadonlyArrayEmpty(events)

/**
 * Only an edit changes where an item is kept: an import's replace and a take-back's restore leave the aisle label as
 * it was.
 *
 * @category predicates
 */
export const OnlyAnEditChangesTheAisleLabel: Rule = ({ before, after, command }) =>
  !ItemState.guards.Stored(before)
  || !ItemState.State.isAnyOf(["Stored"])(after)
  || after.aisle === before.aisle
  || ItemCommand.guards.EditItem(command)

/**
 * A take-back removes only an item unchanged since the create.
 *
 * @category predicates
 */
export const ARemovalIsOnlyOfAnUnchangedItem: Rule = ({ before, after, command }) =>
  !ItemState.guards.Removed(after)
  || ItemState.guards.Removed(before)
  || (ItemCommand.guards.RemoveItem(command) && ItemState.guards.Stored(before) && before.version === command.after)

/**
 * A take-back of an item that is not stored records nothing: only a create records on an item that is absent or
 * removed.
 *
 * @category predicates
 */
export const OnlyACreateRecordsOnAnItemNotStored: Rule = ({ before, command, events }) =>
  ItemState.guards.Stored(before) || ItemCommand.guards.CreateItem(command) || A.isReadonlyArrayEmpty(events)

/**
 * A removed item comes back only by a new create: the same file imported again after its take-back.
 *
 * @category predicates
 */
export const OnlyACreateBringsBackARemovedItem: Rule = ({ before, after, command }) =>
  !ItemState.guards.Removed(before) || ItemState.guards.Removed(after) || ItemCommand.guards.CreateItem(command)

/**
 * Who created a stored item never changes while it is stored.
 *
 * @category predicates
 */
export const AnItemKeepsWhoCreatedIt: Rule = ({ before, after }) =>
  !ItemState.guards.Stored(before)
  || !ItemState.State.isAnyOf(["Stored"])(after)
  || after.createdBy === before.createdBy

/**
 * An item never changes organization.
 *
 * @category predicates
 */
export const AnItemNeverChangesOrganization: Rule = ({ before, after }) =>
  ItemState.guards.Absent(before) || ItemState.guards.Absent(after) || before.organizationId === after.organizationId

/**
 * An item is of the organization its key names: whatever a command leaves is of the organization the command was
 * sent for.
 *
 * @category predicates
 */
export const AnItemIsOfTheOrganizationItsKeyNames: Rule = ({ after, command }) =>
  ItemState.guards.Absent(after) || after.organizationId === command.organizationId

/**
 * Only its own organization changes an item.
 *
 * @category predicates
 */
export const OnlyItsOwnOrganizationChangesIt: Asked = Effect.fn("Item.OnlyItsOwnOrganizationChangesIt")(function* ({
  before
}): Effect.fn.Return<boolean, never, CurrentActor> {
  return ItemState.guards.Absent(before) || (yield* CurrentActor).organizationId === before.organizationId
})

/**
 * A viewer changes nothing.
 *
 * @category predicates
 */
export const AViewerChangesNothing: Asked = Effect.fn("Item.AViewerChangesNothing")(function* (): Effect.fn.Return<
  boolean,
  never,
  CurrentActor
> {
  return (yield* CurrentActor).role !== "viewer"
})

/**
 * The rules of every step of an item: what a command may make of the state before it. Each is one comparison the
 * prover reads, and the lock keeps its text. A step that records nothing (a second create, a restore or a removal of
 * an item that is not stored or was changed since) is a step too, and every rule holds of it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { CurrentActor } from "../Actor/Actor.context.ts"
import * as ItemState from "./Item.state.ts"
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
 * A stored item left as it was, or written as the record and version a command names.
 */
const storedBecomes = (input: {
  readonly before: ItemState.Stored
  readonly after: ItemState.Stored
  readonly namedAt: ItemState.Stored["version"]
  readonly namedFields: ItemState.Stored["fields"]
  readonly namedVersion: ItemState.Stored["version"]
}): boolean =>
  (input.after.fields === input.before.fields && input.after.version === input.before.version)
  || (input.before.version === input.namedAt
    && input.after.fields === input.namedFields
    && input.after.version === input.namedVersion)

/**
 * A replace changes only a stored item, only on the version it names, and to exactly the record and version it
 * brings.
 *
 * @category properties
 */
export const AReplaceIsOnlyOfAStoredItemOnTheVersionItNames: Rule = ({ before, after, command }) => {
  if (!ItemCommand.guards.ReplaceItem(command)) return true
  if (!ItemState.guards.Stored(before)) return after.status === before.status
  if (!ItemState.guards.Stored(after)) return false
  return storedBecomes({
    before,
    after,
    namedAt: command.expect,
    namedFields: command.fields,
    namedVersion: command.version
  })
}

/**
 * A replace keeps what it put aside: its event carries the record and the version the item held before it, which
 * is what a take-back of the replace puts back.
 *
 * @category properties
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
 * @category properties
 */
export const ARestoreIsOnlyOfAnUnchangedItemAndExact: Rule = ({ before, after, command }) => {
  if (!ItemCommand.guards.RestoreItem(command)) return true
  if (!ItemState.guards.Stored(before)) return after.status === before.status
  if (!ItemState.guards.Stored(after)) return false
  return storedBecomes({
    before,
    after,
    namedAt: command.after,
    namedFields: command.fields,
    namedVersion: command.version
  })
}

/**
 * A take-back removes only an item unchanged since the create.
 *
 * @category properties
 */
export const ARemovalIsOnlyOfAnUnchangedItem: Rule = ({ before, after, command }) =>
  !ItemState.guards.Removed(after)
  || ItemState.guards.Removed(before)
  || (ItemCommand.guards.RemoveItem(command) && ItemState.guards.Stored(before) && before.version === command.after)

/**
 * A take-back of an item that is not stored records nothing: only a create records on an item that is absent or
 * removed.
 *
 * @category properties
 */
export const OnlyACreateRecordsOnAnItemNotStored: Rule = ({ before, command, events }) =>
  ItemState.guards.Stored(before) || ItemCommand.guards.CreateItem(command) || A.isReadonlyArrayEmpty(events)

/**
 * A removed item comes back only by a new create: the same file imported again after its take-back.
 *
 * @category properties
 */
export const OnlyACreateBringsBackARemovedItem: Rule = ({ before, after, command }) =>
  !ItemState.guards.Removed(before) || ItemState.guards.Removed(after) || ItemCommand.guards.CreateItem(command)

/**
 * Who created a stored item never changes while it is stored.
 *
 * @category properties
 */
export const AnItemKeepsWhoCreatedIt: Rule = ({ before, after }) =>
  !ItemState.guards.Stored(before) || !ItemState.guards.Stored(after) || after.createdBy === before.createdBy

/**
 * An item never changes organization.
 *
 * @category properties
 */
export const AnItemNeverChangesOrganization: Rule = ({ before, after }) =>
  ItemState.guards.Absent(before) || ItemState.guards.Absent(after) || before.organizationId === after.organizationId

/**
 * An item is of the organization its key names: whatever a command leaves is of the organization the command was
 * sent for.
 *
 * @category properties
 */
export const AnItemIsOfTheOrganizationItsKeyNames: Rule = ({ after, command }) =>
  ItemState.guards.Absent(after) || after.organizationId === command.organizationId

/**
 * Only its own organization changes an item.
 *
 * @category properties
 */
export const OnlyItsOwnOrganizationChangesIt: Asked = Effect.fn("Item.OnlyItsOwnOrganizationChangesIt")(function* ({
  before
}): Effect.fn.Return<boolean, never, CurrentActor> {
  return ItemState.guards.Absent(before) || (yield* CurrentActor).organizationId === before.organizationId
})

/**
 * A viewer changes nothing.
 *
 * @category properties
 */
export const AViewerChangesNothing: Asked = Effect.fn("Item.AViewerChangesNothing")(function* (): Effect.fn.Return<
  boolean,
  never,
  CurrentActor
> {
  return (yield* CurrentActor).role !== "viewer"
})

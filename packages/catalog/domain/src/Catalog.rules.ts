/**
 * The rules of the catalog's model: its three relations, its invariants over every instance at once, the one rule of
 * where every sequence ends up, and one `sometimes` rule per command. Each is written as it was in `Catalog.model.ts`, with its type on its name: the lock
 * keeps a rule's text, and this is that text.
 *
 * **Details**
 *
 * A relation is proved, so the three relations call nothing. The invariants, the `eventually` rule and the `sometimes`
 * rules are searched, never proved: Verify runs them as they are written and does not read their code, so they may
 * call the helpers below.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as Num from "effect/Number"

import * as GroupState from "./Group/Group.state.ts"
import { GroupEvent } from "./Group/events/GroupEvent.union.ts"
import * as ImportState from "./Import/Import.state.ts"
import { ImportEvent } from "./Import/events/ImportEvent.union.ts"
import { ItemEvent } from "./Item/events/ItemEvent.union.ts"
import * as RowState from "./Row/Row.state.ts"
import { RowEvent } from "./Row/events/RowEvent.union.ts"
import * as UploadState from "./Upload/Upload.state.ts"
import { UploadEvent } from "./Upload/events/UploadEvent.union.ts"
import { ActStanding } from "./values/ActStanding.value.ts"

/** One instance as a rule sees it: its name and what it holds. */
type Held<State> = { readonly id: string; readonly state: State }

/** One instance as a `sometimes` rule sees it: the events it recorded. */
type Recorded<Event> = { readonly events: ReadonlyArray<Event> }

/** A guard that picks out the states a rule is about. */
type Picks<State, Picked extends State> = (state: State) => state is Picked

/** What a row or an act on a group names: the import it belongs to and the change that recorded it. */
type OfAChange = { readonly importId: string; readonly change: number }

/** Every import, as an invariant sees them. */
type Imports = ReadonlyArray<Held<ImportState.State>>

/** An import that was staged and not removed: the cases that number changes. */
type StagedImport = Exclude<ImportState.State, ImportState.Unstaged | ImportState.Removed>

/** A row an act has reached: it names its import. */
type ReachedRow = Exclude<RowState.State, RowState.Untouched>

/** The rows, as an invariant sees them. */
type Rows = { readonly Row: ReadonlyArray<Held<RowState.State>> }

/** The acts on groups, as an invariant sees them. */
type Groups = { readonly Group: ReadonlyArray<Held<GroupState.State>> }

/** The acts on groups and the imports, as an invariant over both sees them. */
type GroupsAndImports = Groups & { readonly Import: Imports }

/** The rows and the imports, as an invariant over both sees them. */
type RowsAndImports = Rows & { readonly Import: Imports }

/** A relation of an import and one of its rows. */
type ImportAndRow = { readonly life: Held<ImportState.State>; readonly row: Held<RowState.State> }

/** A relation of an import and one act on a group of its rows. */
type ImportAndGroup = { readonly life: Held<ImportState.State>; readonly group: Held<GroupState.State> }

/** A relation of an upload and an import: the import an upload becomes has the upload's id. */
type UploadAndImport = { readonly upload: Held<UploadState.State>; readonly life: Held<ImportState.State> }

/** The uploads, as a rule over every instance sees them. */
type Uploads = { readonly Upload: ReadonlyArray<Held<UploadState.State>> }

/** A model invariant over the instances of `Over`. */
type Invariant<Over> = (all: Over) => boolean

/** A `sometimes` rule over what every instance of each aggregate recorded. */
type Sometimes = (all: {
  readonly Import: ReadonlyArray<Recorded<ImportEvent>>
  readonly Row: ReadonlyArray<Recorded<RowEvent>>
  readonly Group: ReadonlyArray<Recorded<GroupEvent>>
  readonly Item: ReadonlyArray<Recorded<ItemEvent>>
  readonly Upload: ReadonlyArray<Recorded<UploadEvent>>
}) => boolean

/** Whether a row's state is one an act has reached. */
const reached = (state: RowState.State): state is ReachedRow => !RowState.guards.Untouched(state)

/** Two decisions recorded by the same change of the same import. */
const sameChangeOfOneImport: {
  (b: OfAChange): (a: OfAChange) => boolean
  (a: OfAChange, b: OfAChange): boolean
} = dual(2, (a: OfAChange, b: OfAChange): boolean => a.importId === b.importId && a.change === b.change)

/** `holds` of every instance whose state `picks` picks out. */
const everyHeld: {
  <State, Picked extends State>(
    picks: Picks<State, Picked>,
    holds: (state: Picked) => boolean
  ): (held: ReadonlyArray<Held<State>>) => boolean
  <State, Picked extends State>(
    held: ReadonlyArray<Held<State>>,
    picks: Picks<State, Picked>,
    holds: (state: Picked) => boolean
  ): boolean
} = dual(
  3,
  <State, Picked extends State>(
    held: ReadonlyArray<Held<State>>,
    picks: Picks<State, Picked>,
    holds: (state: Picked) => boolean
  ): boolean => A.every(held, (one) => !picks(one.state) || holds(one.state))
)

/** No two instances whose state `picks` picks out are `alike`. An instance is never compared with itself. */
const noTwoHold: {
  <State, Picked extends State>(
    picks: Picks<State, Picked>,
    alike: (a: Picked, b: Picked) => boolean
  ): (held: ReadonlyArray<Held<State>>) => boolean
  <State, Picked extends State>(
    held: ReadonlyArray<Held<State>>,
    picks: Picks<State, Picked>,
    alike: (a: Picked, b: Picked) => boolean
  ): boolean
} = dual(
  3,
  <State, Picked extends State>(
    held: ReadonlyArray<Held<State>>,
    picks: Picks<State, Picked>,
    alike: (a: Picked, b: Picked) => boolean
  ): boolean =>
    A.every(held, (a) =>
      A.every(held, (b) => a.id === b.id || !picks(a.state) || !picks(b.state) || !alike(a.state, b.state))
    )
)

/**
 * `holds` of the import a row or an act on a group names. A removed import is asked nothing: what it numbered is gone.
 * An import not yet staged has no row and no act on a group, so one found there breaks the rule.
 */
const besideItsImport: {
  (importId: string, holds: (life: StagedImport) => boolean): (imports: Imports) => boolean
  (imports: Imports, importId: string, holds: (life: StagedImport) => boolean): boolean
} = dual(3, (imports: Imports, importId: string, holds: (life: StagedImport) => boolean): boolean =>
  A.every(
    imports,
    (life) =>
      life.id !== importId
      || ImportState.guards.Removed(life.state)
      || (!ImportState.guards.Unstaged(life.state) && holds(life.state))
  )
)

/** `holds` of every decided act on a group, beside the import it was recorded on. */
const everyGroupOfItsImport: {
  (holds: (group: GroupState.Decided, life: StagedImport) => boolean): (all: GroupsAndImports) => boolean
  (all: GroupsAndImports, holds: (group: GroupState.Decided, life: StagedImport) => boolean): boolean
} = dual(2, (all: GroupsAndImports, holds: (group: GroupState.Decided, life: StagedImport) => boolean): boolean =>
  everyHeld(all.Group, GroupState.guards.Decided, (group) =>
    besideItsImport(all.Import, group.importId, (life) => holds(group, life))
  )
)

/** `holds` of every row an act has reached, beside the import it belongs to. */
const everyRowOfItsImport: {
  (holds: (row: ReachedRow, life: StagedImport) => boolean): (all: RowsAndImports) => boolean
  (all: RowsAndImports, holds: (row: ReachedRow, life: StagedImport) => boolean): boolean
} = dual(2, (all: RowsAndImports, holds: (row: ReachedRow, life: StagedImport) => boolean): boolean =>
  everyHeld(all.Row, reached, (row) => besideItsImport(all.Import, row.importId, (life) => holds(row, life)))
)

/** Some instance recorded an event `is` picks out. */
const recorded: {
  <Event>(is: (event: Event) => boolean): (instances: ReadonlyArray<Recorded<Event>>) => boolean
  <Event>(instances: ReadonlyArray<Recorded<Event>>, is: (event: Event) => boolean): boolean
} = dual(2, <Event>(instances: ReadonlyArray<Recorded<Event>>, is: (event: Event) => boolean): boolean =>
  A.some(instances, (one) => A.some(one.events, is))
)

// Relations: proved, so they call nothing.

/**
 * A row that was decided belongs to the organization of its import.
 *
 * @category properties
 */
export const ARowBelongsToItsImportsOrganization: (on: ImportAndRow) => boolean = ({ life, row }) => {
  if (RowState.guards.Untouched(row.state)) return true
  const organization = ImportState.guards.Unstaged(life.state) ? undefined : life.state.organizationId
  // In one predicate, ask whether the row names this import and its organization differs.
  return !Eq.equals([row.state.importId === life.id, row.state.organizationId !== organization], [true, true])
}

/**
 * And so does an act on a group.
 *
 * @category properties
 */
export const AGroupBelongsToItsImportsOrganization: (on: ImportAndGroup) => boolean = ({ life, group }) =>
  GroupState.guards.Untouched(group.state)
  || group.state.importId !== life.id
  || (!ImportState.guards.Unstaged(life.state) && group.state.organizationId === life.state.organizationId)

/**
 * An import that was staged is of the organization its upload was begun in: an upload's id is the id its import has,
 * and no import is staged without the upload it came from.
 *
 * @category properties
 */
export const AnImportIsOfItsUploadsOrganization: (on: UploadAndImport) => boolean = ({ upload, life }) =>
  upload.id !== life.id
  || ImportState.guards.Unstaged(life.state)
  || (!UploadState.guards.Unbegun(upload.state) && upload.state.organizationId === life.state.organizationId)

// Invariants: searched over short sequences, never proved.

/**
 * No two rows of one import ever hold a decision of the same change.
 *
 * @category properties
 */
export const NoTwoRowsHoldTheSameChange: Invariant<Rows> = (all) =>
  noTwoHold(all.Row, RowState.guards.Decided, sameChangeOfOneImport)

/**
 * Nor a row and an act on a group, by the change that decided the group or the one that took it back.
 *
 * @category properties
 */
export const NoRowAndGroupHoldTheSameChange: Invariant<Rows & Groups> = (all) =>
  everyHeld(all.Row, RowState.guards.Decided, (row) =>
    everyHeld(
      all.Group,
      GroupState.guards.Decided,
      (group) =>
        row.importId !== group.importId
        || (row.change !== group.change
          && (ActStanding.guards.InForce(group.standing) || row.change !== group.standing.at))
    )
  )

/**
 * Nor two acts on a group.
 *
 * @category properties
 */
export const NoTwoGroupsHoldTheSameChange: Invariant<Groups> = (all) =>
  noTwoHold(all.Group, GroupState.guards.Decided, sameChangeOfOneImport)

/**
 * An act on a group was recorded, and taken back, by changes its import gave.
 *
 * @category properties
 */
export const AGroupsChangeIsOneItsImportGave: Invariant<GroupsAndImports> = (all) =>
  everyGroupOfItsImport(
    all,
    (group, life) =>
      Num.between(group.change, { minimum: 1, maximum: life.changes })
      && (ActStanding.guards.InForce(group.standing) || group.standing.at <= life.changes)
  )

/**
 * A row's decision, and the change its last undo took back, are changes its import gave. A row that took no undo holds
 * 0 there, so that half is bounded below by 0, not 1: a negative one is refused all the same.
 *
 * @category properties
 */
export const ARowsChangeIsOneItsImportGave: Invariant<RowsAndImports> = (all) =>
  everyRowOfItsImport(
    all,
    (row, life) =>
      Num.between(row.undone.change, { minimum: 0, maximum: life.changes })
      && (!RowState.guards.Decided(row) || Num.between(row.change, { minimum: 1, maximum: life.changes }))
  )

/**
 * A group is taken back by a later change than the one that decided it.
 *
 * @category properties
 */
export const AGroupsUndoComesAfterIt: Invariant<Groups> = (all) =>
  everyHeld(
    all.Group,
    GroupState.guards.Decided,
    (group) => ActStanding.guards.InForce(group.standing) || group.standing.at > group.change
  )

/**
 * The group an import holds as its last in force is in force.
 *
 * @category properties
 */
export const TheLastGroupInForceIsInForce: Invariant<GroupsAndImports> = (all) =>
  everyGroupOfItsImport(all, (group, life) => group.change !== life.topGroup || GroupState.inForce(group))

/**
 * And no group in force is later than it: the one an import holds as its last in force is the last.
 *
 * @category properties
 */
export const NoGroupInForceIsLaterThanTheLastInForce: Invariant<GroupsAndImports> = (all) =>
  everyGroupOfItsImport(all, (group, life) => !GroupState.inForce(group) || group.change <= life.topGroup)

/**
 * No act on a group of an import is later than the one the import holds as its last.
 *
 * @category properties
 */
export const NoGroupActIsLaterThanTheImportsLast: Invariant<GroupsAndImports> = (all) =>
  everyGroupOfItsImport(
    all,
    (group, life) =>
      group.change <= life.lastGroup
      && (ActStanding.guards.InForce(group.standing) || group.standing.at <= life.lastGroup)
  )

// Where every sequence ends up, once nothing is left to react and every scheduled command has come due: searched,
// never proved.

/**
 * Every upload ends: once its deadline has come, none is still on its way.
 *
 * @category properties
 */
export const EveryUploadEnds: Invariant<Uploads> = (all) =>
  A.every(all.Upload, (upload) => !UploadState.guards.Uploading(upload.state))

// Each command can be taken: some sequence of commands, from a model with nothing in it, records its event. A change
// that made the model refuse a command shows here as "never reached". It is a search, and it says nothing of any other
// sequence: that a valid act is taken is what the stories hold.

/**
 * An import can be staged.
 *
 * @category properties
 */
export const AnImportCanBeStaged: Sometimes = (all) => recorded(all.Import, ImportEvent.guards.ImportStaged)

/**
 * A column can be matched.
 *
 * @category properties
 */
export const AColumnCanBeMatched: Sometimes = (all) => recorded(all.Import, ImportEvent.guards.ColumnMatched)

/**
 * A member can withdraw a choice.
 *
 * @category properties
 */
export const AnActCanBeWithdrawn: Sometimes = (all) => recorded(all.Import, ImportEvent.guards.ActWithdrawn)

/**
 * A suggestion can be recorded.
 *
 * @category properties
 */
export const ASuggestionCanBeRecorded: Sometimes = (all) => recorded(all.Import, ImportEvent.guards.SuggestionRecorded)

/**
 * A pass that works out suggestions can end.
 *
 * @category properties
 */
export const ASuggestionPassCanEnd: Sometimes = (all) => recorded(all.Import, ImportEvent.guards.SuggestionPassEnded)

/**
 * An import can be confirmed.
 *
 * @category properties
 */
export const AnImportCanBeConfirmed: Sometimes = (all) => recorded(all.Import, ImportEvent.guards.ImportConfirmed)

/**
 * An import's confirmed items can be written.
 *
 * @category properties
 */
export const AnImportsItemsCanBeWritten: Sometimes = (all) => recorded(all.Import, ImportEvent.guards.ItemsWritten)

/**
 * An import can be taken back.
 *
 * @category properties
 */
export const AnImportCanBeTakenBack: Sometimes = (all) => recorded(all.Import, ImportEvent.guards.ImportTakenBack)

/**
 * An import can be reopened.
 *
 * @category properties
 */
export const AnImportCanBeReopened: Sometimes = (all) => recorded(all.Import, ImportEvent.guards.ImportReopened)

/**
 * An import can be removed.
 *
 * @category properties
 */
export const AnImportCanBeRemoved: Sometimes = (all) => recorded(all.Import, ImportEvent.guards.ImportRemoved)

/**
 * A row can be decided.
 *
 * @category properties
 */
export const ARowCanBeDecided: Sometimes = (all) => recorded(all.Row, RowEvent.guards.RowDecided)

/**
 * A row's decision can be undone.
 *
 * @category properties
 */
export const ARowsDecisionCanBeUndone: Sometimes = (all) => recorded(all.Row, RowEvent.guards.StepUndone)

/**
 * An act on a group can be decided.
 *
 * @category properties
 */
export const AGroupCanBeDecided: Sometimes = (all) => recorded(all.Group, GroupEvent.guards.GroupDecided)

/**
 * An act on a group can be undone.
 *
 * @category properties
 */
export const AGroupCanBeUndone: Sometimes = (all) => recorded(all.Group, GroupEvent.guards.GroupUndone)

/**
 * An item can be created.
 *
 * @category properties
 */
export const AnItemCanBeCreated: Sometimes = (all) => recorded(all.Item, ItemEvent.guards.ItemCreated)

/**
 * An item can be replaced.
 *
 * @category properties
 */
export const AnItemCanBeReplaced: Sometimes = (all) => recorded(all.Item, ItemEvent.guards.ItemReplaced)

/**
 * An item can be restored.
 *
 * @category properties
 */
export const AnItemCanBeRestored: Sometimes = (all) => recorded(all.Item, ItemEvent.guards.ItemRestored)

/**
 * An item can be removed.
 *
 * @category properties
 */
export const AnItemCanBeRemoved: Sometimes = (all) => recorded(all.Item, ItemEvent.guards.ItemRemoved)

/**
 * An item can be edited.
 *
 * @category properties
 */
export const AnItemCanBeEdited: Sometimes = (all) => recorded(all.Item, ItemEvent.guards.ItemEdited)

/**
 * An upload can be begun.
 *
 * @category properties
 */
export const AnUploadCanBeBegun: Sometimes = (all) => recorded(all.Upload, UploadEvent.guards.UploadBegun)

/**
 * An upload can be cancelled.
 *
 * @category properties
 */
export const AnUploadCanBeDiscarded: Sometimes = (all) => recorded(all.Upload, UploadEvent.guards.UploadDiscarded)

/**
 * An upload can end at its deadline.
 *
 * @category properties
 */
export const AnUploadCanExpire: Sometimes = (all) => recorded(all.Upload, UploadEvent.guards.UploadExpired)

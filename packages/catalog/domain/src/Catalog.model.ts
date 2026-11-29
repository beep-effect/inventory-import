/**
 * The catalog's model, as far as it is built: the review of one import, with an act on a group of rows decided as one
 * unit. The import's lifecycle, one instance per decided row, one per act on a group, the four decisions that record
 * an act on the import and on a row or a group, and the rules that hold across them; and one instance per item, which
 * no command of the review reaches yet (a saga sends its commands, at its own item), with `ItemRows`, which writes each
 * item's events into a store. Nothing is hosted and nothing is stored: the screens and the server run on D1 as before,
 * and this model runs in memory under its stories and under Verify, `ItemRows` on its in-memory twin. The one thing
 * not to break: a rule over every instance at once (a model invariant) is searched over short sequences and never
 * proved, and a `sometimes` rule says only that one sequence gets there, so nothing here may be said to be proved of
 * either.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Eq from "effect/Equal"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"

import * as Domain from "@alchemy.run/domain"

import { DraftRows, DraftRowsLive } from "./Draft/DraftRows.projection.ts"
import { ImportActs, ImportActsLive } from "./Draft/ImportActs.stream.ts"
import { ImportReview, ImportReviewLive } from "./Draft/ImportReview.query.ts"
import { MyStepUnder, MyStepUnderLive } from "./Draft/MyStepUnder.query.ts"
import { MySteps, MyStepsLive } from "./Draft/MySteps.query.ts"
import { Group } from "./Group/Group.aggregate.ts"
import * as GroupState from "./Group/Group.state.ts"
import { inForce } from "./Group/Group.state.ts"
import { GroupEvent } from "./Group/events/GroupEvent.union.ts"
import { Import } from "./Import/Import.aggregate.ts"
import * as ImportState from "./Import/Import.state.ts"
import { ImportStatus, ImportStatusLive } from "./Import/ImportStatus.view.ts"
import { ImportEvent } from "./Import/events/ImportEvent.union.ts"
import { Item } from "./Item/Item.aggregate.ts"
import { ItemRows, ItemRowsLive } from "./Item/ItemRows.projection.ts"
import { ItemEvent } from "./Item/events/ItemEvent.union.ts"
import { Deciding } from "./Review/Deciding.decision.ts"
import { DecidingGroup } from "./Review/DecidingGroup.decision.ts"
import { Undoing } from "./Review/Undoing.decision.ts"
import { UndoingGroup } from "./Review/UndoingGroup.decision.ts"
import { Row } from "./Row/Row.aggregate.ts"
import * as RowState from "./Row/Row.state.ts"
import { RowEvent } from "./Row/events/RowEvent.union.ts"

// What the invariants below are said in. An invariant of the model is searched, never proved: Verify runs it as it is
// written and does not read its code, so it may call these. A relation is proved, so the two relations call nothing.

/** One instance as an invariant sees it: its name and what it holds. */
type Held<State> = { readonly id: string; readonly state: State }

/** An import that was staged and not removed: the cases that number changes. */
type StagedImport = Exclude<ImportState.State, ImportState.Unstaged | ImportState.Removed>

/** Two decisions recorded by the same change of the same import. */
const sameChangeOfOneImport = (
  a: { readonly importId: string; readonly change: number },
  b: { readonly importId: string; readonly change: number }
): boolean => a.importId === b.importId && a.change === b.change

/** No two instances that hold a decision are `alike`. An instance is never compared with itself. */
const noTwoHold = <State, Decided extends State>(
  held: ReadonlyArray<Held<State>>,
  decided: (state: State) => state is Decided,
  alike: (a: Decided, b: Decided) => boolean
): boolean =>
  A.every(held, (a) =>
    A.every(held, (b) => a.id === b.id || !decided(a.state) || !decided(b.state) || !alike(a.state, b.state))
  )

/** `holds` of every act on a group that was decided, in force or taken back. */
const everyDecidedGroup = (
  groups: ReadonlyArray<Held<GroupState.State>>,
  holds: (group: GroupState.Decided) => boolean
): boolean => A.every(groups, (group) => !GroupState.guards.Decided(group.state) || holds(group.state))

/**
 * `holds` of every decided act on a group, beside the import it was recorded on. A removed import is asked nothing:
 * what it numbered is gone. An import not yet staged has no act on a group, so one found there breaks the rule.
 */
const everyGroupOfItsImport: {
  (
    all: {
      readonly Group: ReadonlyArray<Held<GroupState.State>>
      readonly Import: ReadonlyArray<Held<ImportState.State>>
    },
    holds: (group: GroupState.Decided, life: StagedImport) => boolean
  ): boolean
  (
    holds: (group: GroupState.Decided, life: StagedImport) => boolean
  ): (all: {
    readonly Group: ReadonlyArray<Held<GroupState.State>>
    readonly Import: ReadonlyArray<Held<ImportState.State>>
  }) => boolean
} = dual(
  2,
  (
    all: {
      readonly Group: ReadonlyArray<Held<GroupState.State>>
      readonly Import: ReadonlyArray<Held<ImportState.State>>
    },
    holds: (group: GroupState.Decided, life: StagedImport) => boolean
  ): boolean =>
    everyDecidedGroup(all.Group, (group) =>
      A.every(
        all.Import,
        (life) =>
          group.importId !== life.id ||
          ImportState.guards.Removed(life.state) ||
          (!ImportState.guards.Unstaged(life.state) && holds(group, life.state))
      )
    )
)

/**
 * `holds` of every row an act has reached, beside the import it belongs to. A removed import is asked nothing, as for
 * a group; an import not yet staged has no row, so one found there breaks the rule.
 */
const everyRowOfItsImport: {
  (
    all: { readonly Row: ReadonlyArray<Held<RowState.State>>; readonly Import: ReadonlyArray<Held<ImportState.State>> },
    holds: (row: ReachedRow, life: StagedImport) => boolean
  ): boolean
  (
    holds: (row: ReachedRow, life: StagedImport) => boolean
  ): (all: {
    readonly Row: ReadonlyArray<Held<RowState.State>>
    readonly Import: ReadonlyArray<Held<ImportState.State>>
  }) => boolean
} = dual(
  2,
  (
    all: { readonly Row: ReadonlyArray<Held<RowState.State>>; readonly Import: ReadonlyArray<Held<ImportState.State>> },
    holds: (row: ReachedRow, life: StagedImport) => boolean
  ): boolean => {
    const besideItsImport = (row: ReachedRow): boolean =>
      A.every(
        all.Import,
        (life) =>
          row.importId !== life.id ||
          ImportState.guards.Removed(life.state) ||
          (!ImportState.guards.Unstaged(life.state) && holds(row, life.state))
      )
    return A.every(all.Row, (row) => RowState.guards.Untouched(row.state) || besideItsImport(row.state))
  }
)

/** A row an act has reached: it names its import. */
type ReachedRow = Exclude<RowState.State, RowState.Untouched>

/**
 * **Details**
 *
 * Today the model is the review of an import: three aggregates (`Import`, `Row`, `Group`) and the four decisions that
 * record an act on the import and on a row or a group. `Item` is beside them: each item decides its own create,
 * replace, restore and removal, and no rule of the model ties an item to an import yet. Its two relations are proved. Its invariants are searched over
 * short sequences and never proved, and each `sometimes` rule says only that one sequence records that command's
 * event.
 *
 * @category models
 * @since 0.0.0
 */
export class Catalog extends Domain.Model(
  "Catalog",
  {
    aggregates: [Import, Row, Group, Item],
    decisions: [Deciding, Undoing, DecidingGroup, UndoingGroup],
    views: [ImportStatus],
    streams: [ImportActs],
    projections: [ItemRows, DraftRows],
    queries: [ImportReview, MySteps, MyStepUnder],
    relations: {
      // A row that was decided belongs to the organization of its import.
      ARowBelongsToItsImportsOrganization: Domain.Relation({
        over: { life: Import, row: Row },
        holds: ({ life, row }) => {
          if (RowState.guards.Untouched(row.state)) return true
          const organization = ImportState.guards.Unstaged(life.state) ? undefined : life.state.organizationId
          // In one predicate, ask whether the row names this import and its organization differs.
          return !Eq.equals([row.state.importId === life.id, row.state.organizationId !== organization], [true, true])
        }
      }),
      // And so does an act on a group.
      AGroupBelongsToItsImportsOrganization: Domain.Relation({
        over: { life: Import, group: Group },
        holds: ({ life, group }) =>
          GroupState.guards.Untouched(group.state) ||
          group.state.importId !== life.id ||
          (!ImportState.guards.Unstaged(life.state) && group.state.organizationId === life.state.organizationId)
      })
    },
    invariants: {
      // No two rows of one import ever hold a decision of the same change.
      NoTwoRowsHoldTheSameChange: (all) => noTwoHold(all.Row, RowState.guards.Decided, sameChangeOfOneImport),
      // Nor a row and an act on a group, by the change that decided the group or the one that took it back.
      NoRowAndGroupHoldTheSameChange: (all) =>
        A.every(all.Row, (row) =>
          everyDecidedGroup(
            all.Group,
            (group) =>
              !RowState.guards.Decided(row.state) ||
              row.state.importId !== group.importId ||
              (row.state.change !== group.change && row.state.change !== group.undoneAt)
          )
        ),
      // Nor two acts on a group.
      NoTwoGroupsHoldTheSameChange: (all) => noTwoHold(all.Group, GroupState.guards.Decided, sameChangeOfOneImport),
      // An act on a group was recorded, and taken back, by changes its import gave.
      AGroupsChangeIsOneItsImportGave: (all) =>
        everyGroupOfItsImport(
          all,
          (group, life) => group.change >= 1 && group.change <= life.changes && group.undoneAt <= life.changes
        ),
      // A row's decision, and the change its last undo took back, are changes its import gave. A row that took no
      // undo holds 0 there, so that half is bounded below by 0, not 1: a negative one is refused all the same
      // (Benjamin, 2026-11-26, from CodeRabbit's finding on pull request 32).
      ARowsChangeIsOneItsImportGave: (all) =>
        everyRowOfItsImport(
          all,
          (row, life) =>
            row.undone.change >= 0 &&
            row.undone.change <= life.changes &&
            (!RowState.guards.Decided(row) || (row.change >= 1 && row.change <= life.changes))
        ),
      // A group is taken back by a later change than the one that decided it.
      AGroupsUndoComesAfterIt: (all) =>
        everyDecidedGroup(all.Group, (group) => inForce(group) || group.undoneAt > group.change),
      // The group an import holds as its last in force is in force.
      TheLastGroupInForceIsInForce: (all) =>
        everyGroupOfItsImport(all, (group, life) => group.change !== life.topGroup || inForce(group)),
      // And no group in force is later than it: the one an import holds as its last in force is the last.
      NoGroupInForceIsLaterThanTheLastInForce: (all) =>
        everyGroupOfItsImport(all, (group, life) => !inForce(group) || group.change <= life.topGroup),
      // No act on a group of an import is later than the one the import holds as its last.
      NoGroupActIsLaterThanTheImportsLast: (all) =>
        everyGroupOfItsImport(all, (group, life) => group.change <= life.lastGroup && group.undoneAt <= life.lastGroup)
    },
    // Each command can be taken: some sequence of commands, from a model with nothing in it, records its event. A
    // change that made the model refuse a command shows here as "never reached". It is a search, and it says nothing
    // of any other sequence: that a valid act is taken is what the stories hold (Benjamin, 2026-11-22: "Yes, one per
    // command").
    sometimes: {
      AnImportCanBeStaged: (all) => A.some(all.Import, (life) => A.some(life.events, ImportEvent.guards.ImportStaged)),
      AColumnCanBeMatched: (all) => A.some(all.Import, (life) => A.some(life.events, ImportEvent.guards.ColumnMatched)),
      ASuggestionCanBeRecorded: (all) =>
        A.some(all.Import, (life) => A.some(life.events, ImportEvent.guards.SuggestionRecorded)),
      AnImportCanBeConfirmed: (all) =>
        A.some(all.Import, (life) => A.some(life.events, ImportEvent.guards.ImportConfirmed)),
      AnImportCanBeTakenBack: (all) =>
        A.some(all.Import, (life) => A.some(life.events, ImportEvent.guards.ImportTakenBack)),
      AnImportCanBeReopened: (all) =>
        A.some(all.Import, (life) => A.some(life.events, ImportEvent.guards.ImportReopened)),
      AnImportCanBeRemoved: (all) =>
        A.some(all.Import, (life) => A.some(life.events, ImportEvent.guards.ImportRemoved)),
      ARowCanBeDecided: (all) => A.some(all.Row, (row) => A.some(row.events, RowEvent.guards.RowDecided)),
      ARowsDecisionCanBeUndone: (all) => A.some(all.Row, (row) => A.some(row.events, RowEvent.guards.StepUndone)),
      AGroupCanBeDecided: (all) => A.some(all.Group, (group) => A.some(group.events, GroupEvent.guards.GroupDecided)),
      AGroupCanBeUndone: (all) => A.some(all.Group, (group) => A.some(group.events, GroupEvent.guards.GroupUndone)),
      AnItemCanBeCreated: (all) => A.some(all.Item, (item) => A.some(item.events, ItemEvent.guards.ItemCreated)),
      AnItemCanBeReplaced: (all) => A.some(all.Item, (item) => A.some(item.events, ItemEvent.guards.ItemReplaced)),
      AnItemCanBeRestored: (all) => A.some(all.Item, (item) => A.some(item.events, ItemEvent.guards.ItemRestored)),
      AnItemCanBeRemoved: (all) => A.some(all.Item, (item) => A.some(item.events, ItemEvent.guards.ItemRemoved))
    }
  },
  { description: "The catalog: the review of an import, its rows, the acts on groups of them, and the acts on each" }
) {}

/**
 * What the model's blocks need to be hosted, merged: the validators of `ImportStatus` and `ImportActs`, the handlers
 * of its two projections, `ItemRows` and `DraftRows`, and of its queries, `ImportReview` and both history reads. A
 * host gives it to `Catalog.layer` with the kernel's `SessionLookup`, an `ItemRowStore` and a `DraftStore`.
 *
 * @category layers
 * @since 0.0.0
 */
export const CatalogHandlers = Layer.mergeAll(
  ImportStatusLive,
  ImportActsLive,
  ItemRowsLive,
  DraftRowsLive,
  ImportReviewLive,
  MyStepsLive,
  MyStepUnderLive
)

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
import type { WorkflowEngine } from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"
import type * as Model from "@alchemy.run/domain/Model"

import type { SessionLookup } from "@inventory/kernel/SessionLookup"

import type { ConfirmPlanStore } from "./Confirm/ConfirmPlanStore.port.ts"
import { DraftRows, DraftRowsLive } from "./Draft/DraftRows.projection.ts"
import type { DraftStore } from "./Draft/DraftStore.port.ts"
import { ImportActs, ImportActsLive } from "./Draft/ImportActs.stream.ts"
import type { ImportBatchStore } from "./Draft/ImportBatchStore.port.ts"
import { ImportBatches, ImportBatchesLive } from "./Draft/ImportBatches.projection.ts"
import { ImportOutcomes, ImportOutcomesLive } from "./Draft/ImportOutcomes.query.ts"
import { ImportResultCounts, ImportResultCountsLive } from "./Draft/ImportResultCounts.query.ts"
import type { ImportResultStore } from "./Draft/ImportResultStore.port.ts"
import { ImportReview, ImportReviewLive } from "./Draft/ImportReview.query.ts"
import { MyStepUnder, MyStepUnderLive } from "./Draft/MyStepUnder.query.ts"
import { MySteps, MyStepsLive } from "./Draft/MySteps.query.ts"
import { Group } from "./Group/Group.aggregate.ts"
import * as GroupState from "./Group/Group.state.ts"
import { GroupEvent } from "./Group/events/GroupEvent.union.ts"
import { Import } from "./Import/Import.aggregate.ts"
import * as ImportState from "./Import/Import.state.ts"
import { ImportStatus, ImportStatusLive } from "./Import/ImportStatus.view.ts"
import { ImportEvent } from "./Import/events/ImportEvent.union.ts"
import { CreateItems, CreateItemsLive } from "./Item/CreateItems.saga.ts"
import type { HeldItems } from "./Item/HeldItems.port.ts"
import { Item } from "./Item/Item.aggregate.ts"
import type { ItemRowStore } from "./Item/ItemRowStore.port.ts"
import { ItemRows, ItemRowsLive } from "./Item/ItemRows.projection.ts"
import { TakeBackItems, TakeBackItemsLive } from "./Item/TakeBackItems.saga.ts"
import { TakeBackItemsOnTakenBack, TakeBackItemsOnTakenBackLive } from "./Item/TakeBackItemsOnTakenBack.policy.ts"
import { WriteOnConfirm, WriteOnConfirmLive } from "./Item/WriteOnConfirm.policy.ts"
import { ItemEvent } from "./Item/events/ItemEvent.union.ts"
import { Deciding } from "./Review/Deciding.decision.ts"
import { DecidingGroup } from "./Review/DecidingGroup.decision.ts"
import { Undoing } from "./Review/Undoing.decision.ts"
import { UndoingGroup } from "./Review/UndoingGroup.decision.ts"
import { Row } from "./Row/Row.aggregate.ts"
import * as RowState from "./Row/Row.state.ts"
import { RowEvent } from "./Row/events/RowEvent.union.ts"

// What the invariants and the `sometimes` rules below are said in. Both are searched, never proved: Verify runs them
// as they are written and does not read their code, so they may call these. A relation is proved, so the two
// relations call nothing.

/** One instance as an invariant sees it: its name and what it holds. */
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
      life.id !== importId ||
      ImportState.guards.Removed(life.state) ||
      (!ImportState.guards.Unstaged(life.state) && holds(life.state))
  )
)

/** The acts on groups and the imports, as an invariant over both sees them. */
type GroupsAndImports = { readonly Group: ReadonlyArray<Held<GroupState.State>>; readonly Import: Imports }

/** The rows and the imports, as an invariant over both sees them. */
type RowsAndImports = { readonly Row: ReadonlyArray<Held<RowState.State>>; readonly Import: Imports }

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

/**
 * **Details**
 *
 * Today the model is the review of an import: three aggregates (`Import`, `Row`, `Group`) and the four decisions that
 * record an act on the import and on a row or a group. `Item` is beside them: each item decides its own create,
 * replace, restore and removal, and no rule of the model ties an item to an import yet. Its two relations are proved.
 * Its invariants are searched over short sequences and never proved, and each `sometimes` rule says only that one
 * sequence records that command's event.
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
    projections: [ItemRows, DraftRows, ImportBatches],
    sagas: [CreateItems, TakeBackItems],
    policies: [WriteOnConfirm, TakeBackItemsOnTakenBack],
    queries: [ImportReview, MySteps, MyStepUnder, ImportResultCounts, ImportOutcomes],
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
        everyHeld(all.Row, RowState.guards.Decided, (row) =>
          everyHeld(
            all.Group,
            GroupState.guards.Decided,
            (group) => row.importId !== group.importId || (row.change !== group.change && row.change !== group.undoneAt)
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
        everyHeld(
          all.Group,
          GroupState.guards.Decided,
          (group) => GroupState.inForce(group) || group.undoneAt > group.change
        ),
      // The group an import holds as its last in force is in force.
      TheLastGroupInForceIsInForce: (all) =>
        everyGroupOfItsImport(all, (group, life) => group.change !== life.topGroup || GroupState.inForce(group)),
      // And no group in force is later than it: the one an import holds as its last in force is the last.
      NoGroupInForceIsLaterThanTheLastInForce: (all) =>
        everyGroupOfItsImport(all, (group, life) => !GroupState.inForce(group) || group.change <= life.topGroup),
      // No act on a group of an import is later than the one the import holds as its last.
      NoGroupActIsLaterThanTheImportsLast: (all) =>
        everyGroupOfItsImport(all, (group, life) => group.change <= life.lastGroup && group.undoneAt <= life.lastGroup)
    },
    // Each command can be taken: some sequence of commands, from a model with nothing in it, records its event. A
    // change that made the model refuse a command shows here as "never reached". It is a search, and it says nothing
    // of any other sequence: that a valid act is taken is what the stories hold (Benjamin, 2026-11-22: "Yes, one per
    // command").
    sometimes: {
      AnImportCanBeStaged: (all) => recorded(all.Import, ImportEvent.guards.ImportStaged),
      AColumnCanBeMatched: (all) => recorded(all.Import, ImportEvent.guards.ColumnMatched),
      ASuggestionCanBeRecorded: (all) => recorded(all.Import, ImportEvent.guards.SuggestionRecorded),
      AnImportCanBeConfirmed: (all) => recorded(all.Import, ImportEvent.guards.ImportConfirmed),
      AnImportsItemsCanBeWritten: (all) => recorded(all.Import, ImportEvent.guards.ItemsWritten),
      AnImportCanBeTakenBack: (all) => recorded(all.Import, ImportEvent.guards.ImportTakenBack),
      AnImportCanBeReopened: (all) => recorded(all.Import, ImportEvent.guards.ImportReopened),
      AnImportCanBeRemoved: (all) => recorded(all.Import, ImportEvent.guards.ImportRemoved),
      ARowCanBeDecided: (all) => recorded(all.Row, RowEvent.guards.RowDecided),
      ARowsDecisionCanBeUndone: (all) => recorded(all.Row, RowEvent.guards.StepUndone),
      AGroupCanBeDecided: (all) => recorded(all.Group, GroupEvent.guards.GroupDecided),
      AGroupCanBeUndone: (all) => recorded(all.Group, GroupEvent.guards.GroupUndone),
      AnItemCanBeCreated: (all) => recorded(all.Item, ItemEvent.guards.ItemCreated),
      AnItemCanBeReplaced: (all) => recorded(all.Item, ItemEvent.guards.ItemReplaced),
      AnItemCanBeRestored: (all) => recorded(all.Item, ItemEvent.guards.ItemRestored),
      AnItemCanBeRemoved: (all) => recorded(all.Item, ItemEvent.guards.ItemRemoved)
    }
  },
  { description: "The catalog: the review of an import, its rows, the acts on groups of them, and the acts on each" }
) {}

/**
 * The ports the model's own blocks may require when their Layers are built: the member record (`SessionLookup`, which
 * every guarded read and query asks), the draft's rows (`DraftStore`), the item rows (`ItemRowStore`), the staged
 * confirm plans (`ConfirmPlanStore`), what an import's confirms wrote that a take-back reaches (`HeldItems`), and
 * what each confirm and take-back did, which `ImportBatches` writes (`ImportBatchStore`) and the Result step's two
 * queries read (`ImportResultStore`). A host gives these; the model gives the rest (its aggregates, views and streams) itself. The HTTP handlers that stay have their
 * own ports, `CatalogPorts` in `Catalog.ports.ts`, checked by `handlersOf`.
 *
 * @category models
 * @since 0.0.0
 */
export type CatalogModelPorts =
  | SessionLookup
  | DraftStore
  | ItemRowStore
  | ConfirmPlanStore
  | HeldItems
  | ImportBatchStore
  | ImportResultStore

/**
 * What `Catalog.layer` asks of its handlers: the `toLayer` of each projection and query and the `validate` of each
 * guarded view and stream (`HandledBy`, `node_modules/@alchemy.run/domain/src/Model.ts:481-495`), read from the model
 * itself, so a block added to `Catalog` and not to `CatalogHandlers` is a type error there.
 *
 * @category models
 * @since 0.0.0
 */
export type CatalogHandled =
  typeof Catalog extends Model.ModelClass<string, infer _Provided, infer Handled, infer _Parts> ? Handled : never

/**
 * What `Catalog.layer` gives the handlers while they are built: a client of each aggregate and decision, and a host of
 * each view, stream, projection and query. The library takes these out of what the model's Layer requires
 * (`node_modules/@alchemy.run/domain/src/Model.ts:277-284`).
 *
 * @category models
 * @since 0.0.0
 */
export type CatalogHosted =
  typeof Catalog extends Model.ModelClass<string, infer Provided, infer _Handled, infer _Parts> ? Provided : never

/**
 * What the model's blocks need to be hosted, merged: the validators of `ImportStatus` and `ImportActs`, the handlers
 * of its projections and queries, the confirm's policy and writer, and the take-back's policy and walk. A host gives
 * the plan store, the held items and the batch and result stores beside the draft and item stores, plus its workflow
 * engine. Its type is
 * the check: `Catalog.layer` leaves what its handlers require free, so a handler that yields a service outside
 * `CatalogModelPorts` and the model's own blocks (a driver, SQL, another context's service) does not type-check here.
 *
 * @category layers
 * @since 0.0.0
 */
export const CatalogHandlers: Layer.Layer<CatalogHandled, never, CatalogModelPorts | CatalogHosted | WorkflowEngine> =
  Layer.mergeAll(
    ImportStatusLive,
    ImportActsLive,
    ItemRowsLive,
    DraftRowsLive,
    ImportBatchesLive,
    ImportReviewLive,
    MyStepsLive,
    MyStepUnderLive,
    ImportResultCountsLive,
    ImportOutcomesLive,
    CreateItemsLive,
    WriteOnConfirmLive,
    TakeBackItemsLive,
    TakeBackItemsOnTakenBackLive
  )

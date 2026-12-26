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
 * The model is a listing: its relations, invariants and `sometimes` rules are named here and written in
 * `Catalog.rules.ts`, where the lock reads their text.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import * as Domain from "@alchemy.run/domain"

import {
  AColumnCanBeMatched,
  AGroupBelongsToItsImportsOrganization,
  AGroupCanBeDecided,
  AGroupCanBeUndone,
  AGroupsChangeIsOneItsImportGave,
  AGroupsUndoComesAfterIt,
  ARowBelongsToItsImportsOrganization,
  ARowCanBeDecided,
  ARowsChangeIsOneItsImportGave,
  ARowsDecisionCanBeUndone,
  ASuggestionCanBeRecorded,
  AnImportCanBeConfirmed,
  AnImportCanBeRemoved,
  AnImportCanBeReopened,
  AnImportCanBeStaged,
  AnImportCanBeTakenBack,
  AnItemCanBeCreated,
  AnItemCanBeRemoved,
  AnItemCanBeReplaced,
  AnItemCanBeRestored,
  NoGroupActIsLaterThanTheImportsLast,
  NoGroupInForceIsLaterThanTheLastInForce,
  NoRowAndGroupHoldTheSameChange,
  NoTwoGroupsHoldTheSameChange,
  NoTwoRowsHoldTheSameChange,
  TheLastGroupInForceIsInForce
} from "./Catalog.rules.ts"
import { DraftRows, DraftRowsLive } from "./Draft/DraftRows.projection.ts"
import { ImportActs, ImportActsLive } from "./Draft/ImportActs.stream.ts"
import { ImportReview, ImportReviewLive } from "./Draft/ImportReview.query.ts"
import { MyStepUnder, MyStepUnderLive } from "./Draft/MyStepUnder.query.ts"
import { MySteps, MyStepsLive } from "./Draft/MySteps.query.ts"
import { Group } from "./Group/Group.aggregate.ts"
import { Import } from "./Import/Import.aggregate.ts"
import { ImportStatus, ImportStatusLive } from "./Import/ImportStatus.view.ts"
import { Item } from "./Item/Item.aggregate.ts"
import { ItemRows, ItemRowsLive } from "./Item/ItemRows.projection.ts"
import { Deciding } from "./Review/Deciding.decision.ts"
import { DecidingGroup } from "./Review/DecidingGroup.decision.ts"
import { Undoing } from "./Review/Undoing.decision.ts"
import { UndoingGroup } from "./Review/UndoingGroup.decision.ts"
import { Row } from "./Row/Row.aggregate.ts"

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
    projections: [ItemRows, DraftRows],
    queries: [ImportReview, MySteps, MyStepUnder],
    relations: {
      ARowBelongsToItsImportsOrganization: Domain.Relation({
        over: { life: Import, row: Row },
        holds: ARowBelongsToItsImportsOrganization
      }),
      AGroupBelongsToItsImportsOrganization: Domain.Relation({
        over: { life: Import, group: Group },
        holds: AGroupBelongsToItsImportsOrganization
      })
    },
    invariants: {
      NoTwoRowsHoldTheSameChange,
      NoRowAndGroupHoldTheSameChange,
      NoTwoGroupsHoldTheSameChange,
      AGroupsChangeIsOneItsImportGave,
      ARowsChangeIsOneItsImportGave,
      AGroupsUndoComesAfterIt,
      TheLastGroupInForceIsInForce,
      NoGroupInForceIsLaterThanTheLastInForce,
      NoGroupActIsLaterThanTheImportsLast
    },
    sometimes: {
      AnImportCanBeStaged,
      AColumnCanBeMatched,
      ASuggestionCanBeRecorded,
      AnImportCanBeConfirmed,
      AnImportCanBeTakenBack,
      AnImportCanBeReopened,
      AnImportCanBeRemoved,
      ARowCanBeDecided,
      ARowsDecisionCanBeUndone,
      AGroupCanBeDecided,
      AGroupCanBeUndone,
      AnItemCanBeCreated,
      AnItemCanBeReplaced,
      AnItemCanBeRestored,
      AnItemCanBeRemoved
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

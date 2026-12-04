/**
 * One row of one import's review as its own instance. The row decides nothing alone: `Deciding` and `Undoing` record
 * its events. It holds its decision with the number of the change that recorded it, the decision under it in full, and
 * every decision below that one sealed into one text, which the row compares and never reads. An undo at any depth has
 * to bring the level it uncovers, and the row takes it only when it seals to exactly the text it holds. The one thing
 * not to break is `seal`'s, in `Level`.
 *
 * **Details**
 *
 * Verify reads the code of the files listed here, not only their types: the `.event.ts` evolves, the `.transition.ts`
 * rules and the `.state.ts` invariants. A case is told by its schema's own guard (`RowState.guards`), read through the
 * repository's patch (the dependency patch notes); the union is exported from `Row.state.ts`, because the prover takes
 * a schema from what a file exports. `initial` is built by its case's own `make`, with each field left out taken from
 * its constructor default.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import * as RowState from "./Row.state.ts"
import {
  ARowIsUndecidedOnlyWhenNothingWasUnder,
  ARowKeepsTheSizeOfBelow,
  ARowNeverChangesImportOrOrganization
} from "./Row.transition.ts"
import * as RowDecided from "./events/RowDecided.event.ts"
import * as StepUndone from "./events/StepUndone.event.ts"
import { noUndo } from "./values/Undone.value.ts"

/**
 * One row of one import's review: its decision, the one under it, and the rest sealed
 *
 * **Details**
 *
 * A row has no command of its own, so the rules about who may change a row are rules of the two decisions that record
 * on it (`Deciding` and `Undoing`): an aggregate's rule may read only what its own commands' middleware provides.
 *
 * @category models
 */
export class Row extends Domain.Aggregate(
  "Row",
  {
    id: S.String,
    state: RowState.State,
    initial: RowState.Untouched.make({ undone: noUndo }),
    invariants: {
      TheSizeOfByIsTrue: RowState.TheSizeOfByIsTrue,
      TheSizeOfStepIsTrue: RowState.TheSizeOfStepIsTrue,
      TheSizeOfFlagsIsTrue: RowState.TheSizeOfFlagsIsTrue,
      TheSizeOfLabelIsTrue: RowState.TheSizeOfLabelIsTrue
    },
    transitions: {
      ARowIsUndecidedOnlyWhenNothingWasUnder,
      ARowNeverChangesImportOrOrganization,
      ARowKeepsTheSizeOfBelow
    },
    events: [RowDecided.Event, StepUndone.Event],
    evolve: { RowDecided: RowDecided.evolve, StepUndone: StepUndone.evolve }
  },
  $I.named("Row", {
    description: "One row of one import's review: its decision, the one under it, and the rest sealed"
  })
) {}

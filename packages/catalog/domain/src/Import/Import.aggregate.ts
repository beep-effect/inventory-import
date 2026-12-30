/**
 * One import's lifecycle as its own instance, with no list in its state: staged, matched, confirmed, taken back, opened
 * again, removed. It numbers every change. A confirm, a take-back, a reopen and a remove each name the last change
 * their sender's screen has received, with none before it missing, and are refused on any other. An act on a group of
 * rows is one change, recorded with the group's own instance; the import holds its number as the last group act, and
 * the number of the last group still in force, the only one that may be taken back ("Only the last group act"). Rows
 * and groups are not here: each decided row is its own instance (`Row`), each group act its own (`Group`), and the four
 * decisions record an act on the import and on one of them, or on neither. The import does not decide its own
 * staging: the staging decision records `ImportStaged` on it, in one write with the finish of its upload. The one
 * thing not to break: a rule is one comparison. The prover takes both sides of every `&&`, `||` and `?:` it cannot
 * settle, in the code and in every rule a decision reads, and past 4,096 paths it proves nothing.
 *
 * **Details**
 *
 * Verify reads the code of the files listed here, not only their types: the `.command.ts` decides, the `.event.ts`
 * evolves, the `.transition.ts` rules and the `.state.ts` invariants. A case is told by its schema's own guard
 * (`ImportState.guards`, `ImportCommand.guards`, `ImportEvent.guards`, `isAnyOf`), read through the repository's patch
 * (the dependency patch notes); each union is exported from its `.state.ts` or `.union.ts`, because the prover takes a
 * schema from what a file exports. `initial` is built by its case's own `make`, with the status and every count a
 * `make` leaves out taken from the case's constructor defaults, and an event or a rejection built with `make` is read
 * as the instance it builds, through the same patches: no file of the model turns a diagnostic off.
 *
 * @packageDocumentation
 */

import * as Domain from "@alchemy.run/domain"

import { $I } from "../internal/identity.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import * as ImportState from "./Import.state.ts"
import {
  AConfirmLeavesAClosedImportsStatusAsItWas,
  AConfirmNamesEveryChange,
  ADeadlineEndsOnlyThePassItWasSetFor,
  AMatchHoldsTheColumnsItSays,
  AMatchIsMadeOnTheLastOne,
  AMatchIsOfThisOpening,
  AMatchIsTheNextOne,
  APlanDoesWhatWasShown,
  APlanIsOfEveryChange,
  ARemovedImportStaysRemoved,
  ASuggestionNamesItsAgent,
  ASuggestionWritesNothing,
  ATakeBackIsOfEverythingInForce,
  AViewerChangesNothing,
  AWalkIsRecordedOnceForTheLastTakeBack,
  AWalkSaysWhatItDid,
  AWithdrawnStepIsNeverMatched,
  AWithdrawnStepStaysWithdrawn,
  AnAgentAsksNoHigherThanItsRole,
  AnImportIsOpenedAgainOnlyByReopen,
  AnImportNeverChangesOrganization,
  AndOfEverythingReplaced,
  EveryChangeHasItsOwnNumber,
  EveryConfirmEndsItsOpening,
  EveryEventSaysWhose,
  NothingIsWrittenBeforeConfirm,
  NothingReopensOrConfirmsWhileItemsAreTakenBack,
  OnlyAConfirmWithItemsWrittenIsReopened,
  OnlyAConfirmWithItemsWrittenIsTakenBack,
  OnlyAnImportWithAConfirmStandingIsTakenBack,
  OnlyAnImportWithNothingInForceIsRemoved,
  OnlyItsOwnOrganizationChangesAnImport,
  OnlyOnePassRunsAtATime,
  TheMatchingMovesOnlyOnAnOpenImport,
  TheRestNameEveryChangeToo
} from "./Import.transition.ts"
import * as AuthorizeConfirmPlanExpiry from "./commands/AuthorizeConfirmPlanExpiry.command.ts"
import * as ConfirmImport from "./commands/ConfirmImport.command.ts"
import * as EndSuggestionPass from "./commands/EndSuggestionPass.command.ts"
import * as ExpireSuggestionPass from "./commands/ExpireSuggestionPass.command.ts"
import * as MarkItemsTakenBack from "./commands/MarkItemsTakenBack.command.ts"
import * as MarkItemsWritten from "./commands/MarkItemsWritten.command.ts"
import * as MatchColumn from "./commands/MatchColumn.command.ts"
import * as RecordSuggestion from "./commands/RecordSuggestion.command.ts"
import * as RemoveImport from "./commands/RemoveImport.command.ts"
import * as ReopenImport from "./commands/ReopenImport.command.ts"
import * as TakeBackImport from "./commands/TakeBackImport.command.ts"
import * as WithdrawAct from "./commands/WithdrawAct.command.ts"
import * as ActCounted from "./events/ActCounted.event.ts"
import * as ActWithdrawn from "./events/ActWithdrawn.event.ts"
import * as ColumnMatched from "./events/ColumnMatched.event.ts"
import * as ConfirmPlanFenced from "./events/ConfirmPlanFenced.event.ts"
import * as GroupCounted from "./events/GroupCounted.event.ts"
import * as ImportConfirmed from "./events/ImportConfirmed.event.ts"
import * as ImportRemoved from "./events/ImportRemoved.event.ts"
import * as ImportReopened from "./events/ImportReopened.event.ts"
import * as ImportStaged from "./events/ImportStaged.event.ts"
import * as ImportTakenBack from "./events/ImportTakenBack.event.ts"
import * as ItemsTakenBack from "./events/ItemsTakenBack.event.ts"
import * as ItemsWritten from "./events/ItemsWritten.event.ts"
import * as SuggestionPassEnded from "./events/SuggestionPassEnded.event.ts"
import * as SuggestionRecorded from "./events/SuggestionRecorded.event.ts"

/**
 * One import's lifecycle, which numbers every change of its review
 *
 * **Details**
 *
 * An import is staged, matched, confirmed, taken back, opened again and removed, and holds the number of its last
 * change. Every act of the review goes through it, so it can order a confirm among them. Rows and group acts are not
 * in its state: each is its own instance, and the four decisions record an act on the import and on one of them, or
 * on neither.
 *
 * @category models
 */
export class Import extends Domain.Aggregate(
  "Import",
  {
    id: ImportKey,
    state: ImportState.State,
    initial: ImportState.Unstaged.make({}),
    invariants: {
      OutcomesAddUpToTheRows: ImportState.OutcomesAddUpToTheRows,
      NoMoreInForceThanRows: ImportState.NoMoreInForceThanRows,
      NothingStandsThatWasTakenBack: ImportState.NothingStandsThatWasTakenBack,
      WhatIsInForceThenIsWhatWasKept: ImportState.WhatIsInForceThenIsWhatWasKept
    },
    transitions: {
      NothingIsWrittenBeforeConfirm,
      AConfirmLeavesAClosedImportsStatusAsItWas,
      AConfirmNamesEveryChange,
      APlanIsOfEveryChange,
      APlanDoesWhatWasShown,
      TheRestNameEveryChangeToo,
      EveryChangeHasItsOwnNumber,
      OnlyAnImportWithAConfirmStandingIsTakenBack,
      OnlyAConfirmWithItemsWrittenIsReopened,
      OnlyAConfirmWithItemsWrittenIsTakenBack,
      NothingReopensOrConfirmsWhileItemsAreTakenBack,
      ATakeBackIsOfEverythingInForce,
      AndOfEverythingReplaced,
      AWalkIsRecordedOnceForTheLastTakeBack,
      AWalkSaysWhatItDid,
      EveryEventSaysWhose,
      AMatchIsOfThisOpening,
      AWithdrawnStepIsNeverMatched,
      AWithdrawnStepStaysWithdrawn,
      EveryConfirmEndsItsOpening,
      ASuggestionWritesNothing,
      AMatchIsMadeOnTheLastOne,
      AMatchHoldsTheColumnsItSays,
      AMatchIsTheNextOne,
      TheMatchingMovesOnlyOnAnOpenImport,
      AnImportIsOpenedAgainOnlyByReopen,
      ARemovedImportStaysRemoved,
      OnlyAnImportWithNothingInForceIsRemoved,
      AnImportNeverChangesOrganization,
      OnlyItsOwnOrganizationChangesAnImport,
      AViewerChangesNothing,
      AnAgentAsksNoHigherThanItsRole,
      ASuggestionNamesItsAgent,
      OnlyOnePassRunsAtATime,
      ADeadlineEndsOnlyThePassItWasSetFor
    },
    commands: [
      MatchColumn.Command,
      WithdrawAct.Command,
      RecordSuggestion.Command,
      EndSuggestionPass.Command,
      ExpireSuggestionPass.Command,
      ConfirmImport.Command,
      MarkItemsWritten.Command,
      AuthorizeConfirmPlanExpiry.Command,
      TakeBackImport.Command,
      MarkItemsTakenBack.Command,
      ReopenImport.Command,
      RemoveImport.Command
    ],
    events: [ImportStaged.Event, ActCounted.Event, GroupCounted.Event],
    keyOf: (cmd) => cmd.importId,
    reply: { AuthorizeConfirmPlanExpiry: AuthorizeConfirmPlanExpiry.reply },
    decide: {
      MatchColumn: MatchColumn.decide,
      WithdrawAct: WithdrawAct.decide,
      RecordSuggestion: RecordSuggestion.decide,
      EndSuggestionPass: EndSuggestionPass.decide,
      ExpireSuggestionPass: ExpireSuggestionPass.decide,
      ConfirmImport: ConfirmImport.decide,
      MarkItemsWritten: MarkItemsWritten.decide,
      AuthorizeConfirmPlanExpiry: AuthorizeConfirmPlanExpiry.decide,
      TakeBackImport: TakeBackImport.decide,
      MarkItemsTakenBack: MarkItemsTakenBack.decide,
      ReopenImport: ReopenImport.decide,
      RemoveImport: RemoveImport.decide
    },
    evolve: {
      ImportStaged: ImportStaged.evolve,
      ColumnMatched: ColumnMatched.evolve,
      ActWithdrawn: ActWithdrawn.evolve,
      ActCounted: ActCounted.evolve,
      GroupCounted: GroupCounted.evolve,
      SuggestionRecorded: SuggestionRecorded.evolve,
      SuggestionPassEnded: SuggestionPassEnded.evolve,
      ImportConfirmed: ImportConfirmed.evolve,
      ItemsWritten: ItemsWritten.evolve,
      ConfirmPlanFenced: ConfirmPlanFenced.evolve,
      ImportTakenBack: ImportTakenBack.evolve,
      ItemsTakenBack: ItemsTakenBack.evolve,
      ImportReopened: ImportReopened.evolve,
      ImportRemoved: ImportRemoved.evolve
    }
  },
  $I.named("Import", { description: "One import's lifecycle, which numbers every change of its review" })
) {}

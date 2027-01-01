/**
 * The groups Fallow's nightly mutation testing deals the domain packages' sources into, one runner for each: every
 * source file of a package is in one group.
 *
 * **Details**
 *
 * decision: fallows-catalog-sample-is-split-at-its-present-size
 *
 * Dealt by the seconds Fallow's own reports measured for each file's edits, largest file first, a folder's files
 * together where the groups weigh the same. Two edits in five had no measured time when the catalog's groups were dealt:
 * theirs is an estimate, the mean of the measured edits that as many tests reach. Each of the first six groups is one
 * file whose edits alone are a group's share. The usage groups are wholly measured. A new file goes in any group of its
 * package; `beep laws ci-partitions` refuses one that is in none or in two.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"

import { FallowGroup } from "./FallowGroup.schema.ts"

const catalog = "packages/catalog/domain"
const usage = "packages/usage/domain"

/**
 * The packages whose every source file is in a group.
 *
 * @category constants
 */
export const mutationRoots: A.NonEmptyReadonlyArray<string> = [catalog, usage]

/**
 * The groups, in the order the workflow's matrix names them.
 *
 * @category constants
 */
export const fallowGroups: ReadonlyArray<FallowGroup> = [
  FallowGroup.make({
    id: "catalog-01",
    root: catalog,
    files: ["src/internal/memoryLandings.ts"]
  }),
  FallowGroup.make({
    id: "catalog-02",
    root: catalog,
    files: ["src/Import/Rematch.rules.ts"]
  }),
  FallowGroup.make({
    id: "catalog-03",
    root: catalog,
    files: ["src/Draft/DraftRows.projection.ts"]
  }),
  FallowGroup.make({
    id: "catalog-04",
    root: catalog,
    files: ["src/internal/memoryConfirms.ts"]
  }),
  FallowGroup.make({
    id: "catalog-05",
    root: catalog,
    files: ["src/Import/Imports.handler.ts"]
  }),
  FallowGroup.make({
    id: "catalog-06",
    root: catalog,
    files: ["src/Suggestion/Suggest.rules.ts"]
  }),
  FallowGroup.make({
    id: "catalog-07",
    root: catalog,
    files: [
      "src/Import/values/CatalogueEntry.value.ts",
      "src/Import/values/FailedKind.value.ts",
      "src/Import/values/ItemWriteTotals.value.ts",
      "src/Import/values/StoredTakeBackPreview.value.ts",
      "src/Import/values/TakeBackPreviewRead.value.ts",
      "src/Import/values/TakeBackReach.value.ts",
      "src/Import/values/Upload.value.ts",
      "src/Review/Review.rules.ts",
      "src/values/ActStanding.value.ts",
      "src/values/Change.value.ts",
      "src/values/Patch.value.ts",
      "src/values/RowStatus.value.ts",
      "src/values/Size.value.ts",
      "src/values/SplitPart.value.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-08",
    root: catalog,
    files: [
      "src/Draft/values/DecisionStep.value.ts",
      "src/Draft/values/DraftActivityLine.value.ts",
      "src/Draft/values/ImportBatch.value.ts",
      "src/Import/values/ColumnsAt.value.ts",
      "src/Import/values/DecisionsMade.value.ts",
      "src/Import/values/Digest.value.ts",
      "src/Import/values/DraftStamp.value.ts",
      "src/Import/values/OutOfForce.value.ts",
      "src/Import/values/StagedFileName.value.ts",
      "src/Import/values/StoredDecisions.value.ts",
      "src/Import/values/TakeBackCounts.value.ts",
      "src/Import/values/TakeBackWalk.value.ts",
      "src/Import/values/TakenBackJson.value.ts",
      "src/Review/internal/faults.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-09",
    root: catalog,
    files: [
      "src/Answer/values/AllowanceAnswer.value.ts",
      "src/Answer/values/CatalogModelPurpose.value.ts",
      "src/Answer/values/ScriptedAnswer.value.ts",
      "src/Draft/ImportBatches.rules.ts",
      "src/Item/events/ItemCreated.event.ts",
      "src/Item/events/ItemEdited.event.ts",
      "src/Item/events/ItemEvent.union.ts",
      "src/Item/events/ItemRemoved.event.ts",
      "src/Item/events/ItemReplaced.event.ts",
      "src/Item/events/ItemRestored.event.ts",
      "src/Review/values/ActionNotice.value.ts",
      "src/Review/values/GroupPatches.value.ts",
      "src/Review/values/GroupRows.value.ts",
      "src/Review/values/Part.value.ts",
      "src/Review/values/Patch.value.ts",
      "src/Review/values/ReviewTable.value.ts",
      "src/Review/values/RowItem.value.ts",
      "src/Review/values/RowPart.value.ts",
      "src/Staging/Pieces.rules.ts",
      "src/Staging/TableJson.rules.ts",
      "src/Staging/Upload.rules.ts",
      "src/Staging/values/DecodedTable.value.ts",
      "src/Upload/commands/BeginUpload.command.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-10",
    root: catalog,
    files: [
      "src/Group/events/GroupDecided.event.ts",
      "src/Group/events/GroupEvent.union.ts",
      "src/Group/events/GroupUndone.event.ts",
      "src/Import/values/TakenBack.value.ts",
      "src/Item/ItemPage.rules.ts",
      "src/Item/commands/ItemCommand.union.ts",
      "src/Item/commands/RemoveItem.command.ts",
      "src/Item/commands/ReplaceItem.command.ts",
      "src/Item/commands/RestoreItem.command.ts",
      "src/Review/values/DateField.value.ts",
      "src/Review/values/ProblemKindId.value.ts",
      "src/Review/values/Proposal.value.ts",
      "src/Review/values/RuleFixMode.value.ts",
      "src/Row/events/RowDecided.event.ts",
      "src/Row/events/RowEvent.union.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-11",
    root: catalog,
    files: [
      "src/Answer/ModelAnswer.rules.ts",
      "src/Answer/ScriptedAnswer.memory.ts",
      "src/Group/ForgetGroup.rewrite.ts",
      "src/Group/Group.aggregate.ts",
      "src/Group/Group.state.ts",
      "src/Group/Group.transition.ts",
      "src/Item/CreateItems.saga.ts",
      "src/Item/values/CreateVersion.value.ts",
      "src/Item/values/CreatedOn.value.ts",
      "src/Item/values/EditAudit.value.ts",
      "src/Item/values/HeldCreate.value.ts",
      "src/Item/values/HeldReplace.value.ts",
      "src/Item/values/ItemInstance.value.ts",
      "src/Item/values/ItemRow.value.ts",
      "src/Item/values/ItemRowWrite.value.ts",
      "src/Item/values/ItemRowsState.value.ts",
      "src/Item/values/ItemValues.value.ts",
      "src/Item/values/ReplacedCopy.value.ts",
      "src/Item/values/VersionedItem.value.ts",
      "src/Item/values/WriteMark.value.ts",
      "src/internal/pascalReviewText.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-12",
    root: catalog,
    files: [
      "src/Actor/Actor.context.ts",
      "src/Actor/Session.middleware.ts",
      "src/Reading/values/Cell.value.ts",
      "src/Reading/values/CellType.value.ts",
      "src/Reading/values/ExtraCell.value.ts",
      "src/Reading/values/Note.value.ts",
      "src/Reading/values/Row.value.ts",
      "src/Reading/values/SheetChoice.value.ts",
      "src/Reading/values/SheetSummary.value.ts",
      "src/Review/commands/DecideGroup.command.ts",
      "src/Review/commands/UndoRowStep.command.ts",
      "src/Row/events/StepUndone.event.ts",
      "src/Suggestion/Decider.external.ts",
      "src/Suggestion/DeciderStatus.external.ts",
      "src/Suggestion/SuggestOnAsk.policy.ts",
      "src/Suggestion/SuggesterStatus.external.ts",
      "src/Suggestion/SuggestionPass.memory.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-13",
    root: catalog,
    files: [
      "src/Draft/DecisionHistory.rules.ts",
      "src/Draft/ImportResult.rules.ts",
      "src/Import/commands/MarkItemsWritten.command.ts",
      "src/Review/Deciding.decision.ts",
      "src/Review/Deciding.transition.ts",
      "src/Review/DecidingGroup.decision.ts",
      "src/Review/DecidingGroup.transition.ts",
      "src/Review/NotImported.rules.ts",
      "src/Review/ReviewFold.rules.ts",
      "src/Review/ReviewReply.rules.ts",
      "src/Review/ReviewTable.rules.ts",
      "src/Review/StoredUnderFile.rules.ts",
      "src/Review/UndoingGroup.transition.ts",
      "src/Upload/ForgetUpload.rewrite.ts",
      "src/Upload/Upload.aggregate.ts",
      "src/Upload/Upload.rejection.ts",
      "src/Upload/Upload.state.ts",
      "src/Upload/Upload.transition.ts",
      "src/Upload/UploadCommands.port.ts",
      "src/Upload/UploadPieces.projection.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-14",
    root: catalog,
    files: [
      "src/Draft/StoredHistory.rules.ts",
      "src/Draft/values/BatchOutcome.value.ts",
      "src/Draft/values/BatchTookBack.value.ts",
      "src/Draft/values/DraftFact.value.ts",
      "src/Draft/values/DraftStart.value.ts",
      "src/Draft/values/DraftWrite.value.ts",
      "src/Draft/values/StoredEvent.value.ts",
      "src/Draft/values/StoredResult.value.ts",
      "src/Import/events/ItemsWritten.event.ts",
      "src/Review/Acting.transition.ts",
      "src/Review/CellReading.rules.ts",
      "src/Review/Mapping.rules.ts",
      "src/Review/Undoing.decision.ts",
      "src/Review/ValueText.rules.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-15",
    root: catalog,
    files: [
      "src/Assistant/Assistant.handler.ts",
      "src/Assistant/AssistantLog.port.ts",
      "src/Assistant/ViewQuestion.rules.ts",
      "src/Assistant/ViewReader.memory.ts",
      "src/Assistant/ViewReader.port.ts",
      "src/Import/CatalogRecords.view.ts",
      "src/Import/CatalogueHistory.external.ts",
      "src/Import/ForgetImport.rewrite.ts",
      "src/Import/Import.aggregate.ts",
      "src/Import/Import.metrics.ts",
      "src/Import/Import.transition.ts",
      "src/Import/ImportChanges.query.ts",
      "src/Import/ImportCommands.port.ts",
      "src/Import/ImportHistory.stream.ts",
      "src/Import/ImportListStore.memory.ts",
      "src/Import/ImportListStore.port.ts",
      "src/Import/ImportMailer.external.ts",
      "src/Import/ImportReader.rules.ts",
      "src/Import/ImportStore.port.ts",
      "src/Import/ItemsSettled.view.ts",
      "src/Import/PastImports.query.ts",
      "src/Import/StageUpload.port.ts",
      "src/Import/TakeBackPreview.query.ts",
      "src/Import/TakeBackPreview.rules.ts",
      "src/Import/TakeBackPreviewStore.memory.ts",
      "src/Import/TakeBackPreviewStore.port.ts",
      "src/Import/TeamChannel.handler.ts",
      "src/Import/TeamChannel.memory.ts",
      "src/Review/commands/DecideRow.command.ts",
      "src/Suggestion/SuggestionDeadline.policy.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-16",
    root: catalog,
    files: [
      "src/Confirm/Confirm.rules.ts",
      "src/Confirm/StillWriting.rules.ts",
      "src/Item/CatalogueCapture.rules.ts",
      "src/Item/ForgetItem.rewrite.ts",
      "src/Item/HeldItems.memory.ts",
      "src/Item/HeldItems.port.ts",
      "src/Item/Item.aggregate.ts",
      "src/Item/Item.rejection.ts",
      "src/Item/Item.transition.ts",
      "src/Item/ItemFacets.query.ts",
      "src/Item/ItemPages.port.ts",
      "src/Item/ItemReply.rules.ts",
      "src/Item/ItemRowStore.port.ts",
      "src/Item/ItemRowWrite.rules.ts",
      "src/Item/ItemsPage.query.ts",
      "src/Item/LegacyMemory.port.ts",
      "src/Item/TakeBackItemsOnTakenBack.policy.ts",
      "src/Item/VersionedItems.memory.ts",
      "src/Item/VersionedItems.port.ts",
      "src/Item/WriteOnConfirm.policy.ts",
      "src/Review/internal/proposals.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-17",
    root: catalog,
    files: [
      "src/Draft/values/BatchChange.value.ts",
      "src/Draft/values/BatchStaged.value.ts",
      "src/Draft/values/BatchWalked.value.ts",
      "src/Draft/values/DecisionHistory.value.ts",
      "src/Draft/values/DecisionRow.value.ts",
      "src/Draft/values/DraftActivity.value.ts",
      "src/Draft/values/DraftMatchActivity.value.ts",
      "src/Draft/values/DraftPlace.value.ts",
      "src/Draft/values/DraftStanding.value.ts",
      "src/Draft/values/DraftUploadActivity.value.ts",
      "src/Draft/values/HistoryRow.value.ts",
      "src/Import/commands/StageImport.command.ts",
      "src/Item/Item.state.ts",
      "src/Item/ItemEdit.memory.ts",
      "src/Item/ItemRowStore.memory.ts",
      "src/Item/ItemsBySku.query.ts",
      "src/Upload/commands/DiscardUpload.command.ts",
      "src/Upload/commands/ExpireUpload.command.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-18",
    root: catalog,
    files: [
      "src/Confirm/ConfirmPlanStore.memory.ts",
      "src/Import/events/ActCounted.event.ts",
      "src/Import/events/ImportConfirmed.event.ts",
      "src/Import/events/ImportEvent.union.ts",
      "src/Import/events/ImportRemoved.event.ts",
      "src/Import/events/ImportStaged.event.ts",
      "src/Import/events/ItemsTakenBack.event.ts",
      "src/Reading/SheetLayout.rules.ts",
      "src/Reading/Spreadsheet.rules.ts",
      "src/Reading/values/Column.value.ts",
      "src/Reading/values/NoteKind.value.ts",
      "src/Reading/values/RefusedFile.value.ts",
      "src/Reading/values/WorkbookFormat.value.ts",
      "src/Row/ForgetRow.rewrite.ts",
      "src/Row/Row.aggregate.ts",
      "src/Row/Row.state.ts",
      "src/Row/Row.transition.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-19",
    root: catalog,
    files: [
      "src/Import/MailOnConfirm.policy.ts",
      "src/Item/ItemEdit.rules.ts",
      "src/Item/ItemRows.projection.ts",
      "src/Suggestion/SuggestQuestion.rules.ts",
      "src/Suggestion/Suggester.external.ts",
      "src/Suggestion/SuggestionPass.saga.ts",
      "src/Suggestion/SuggestionStore.port.ts",
      "src/Suggestion/values/PassOutcome.value.ts",
      "src/Suggestion/values/StoreSuggestions.value.ts",
      "src/Suggestion/values/SuggestAnswer.value.ts",
      "src/internal/channelNotice.ts",
      "src/internal/evolveBy.ts",
      "src/internal/identity.ts",
      "src/internal/itemSagaServices.ts",
      "src/internal/memberNow.ts",
      "src/internal/memoryDrafts.ts",
      "src/internal/rejectionUnion.ts",
      "src/internal/stepDefect.ts",
      "src/internal/stepRetry.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-20",
    root: catalog,
    files: [
      "src/Draft/ImportResultStore.memory.ts",
      "src/Draft/ReviewChoices.rules.ts",
      "src/Draft/values/BatchConfirmed.value.ts",
      "src/Draft/values/BatchLine.value.ts",
      "src/Draft/values/BatchWritten.value.ts",
      "src/Draft/values/DraftRead.value.ts",
      "src/Draft/values/InputPlace.value.ts",
      "src/Draft/values/PageCursor.value.ts",
      "src/Draft/values/ResultCounts.value.ts",
      "src/Draft/values/UndoLevel.value.ts",
      "src/Review/internal/context.ts",
      "src/Upload/events/UploadBegun.event.ts",
      "src/Upload/events/UploadDiscarded.event.ts",
      "src/Upload/events/UploadEvent.union.ts",
      "src/Upload/events/UploadExpired.event.ts",
      "src/Upload/events/UploadFinished.event.ts",
      "src/internal/catalogueSteps.ts",
      "src/internal/memoryUploads.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-21",
    root: catalog,
    files: [
      "src/Answer/CallAllowance.external.ts",
      "src/Answer/ModelAllowance.port.ts",
      "src/Confirm/ConfirmPlanExpiry.rules.ts",
      "src/Import/Import.state.ts",
      "src/Import/commands/RecordSuggestion.command.ts",
      "src/Import/values/Columns.value.ts",
      "src/Import/values/ConfirmPlanHistory.value.ts",
      "src/Import/values/ConfirmTaken.value.ts",
      "src/Import/values/Draft.value.ts",
      "src/Import/values/DraftStatus.value.ts",
      "src/Import/values/FailedWrite.value.ts",
      "src/Import/values/FieldColumns.value.ts",
      "src/Import/values/ImportListQuery.value.ts",
      "src/Import/values/ImportNotice.value.ts",
      "src/Import/values/MovesJson.value.ts",
      "src/Import/values/OpenDraft.value.ts",
      "src/Import/values/PastImportListQuery.value.ts",
      "src/Import/values/WithdrawnActs.value.ts",
      "src/Suggestion/Suggestions.handler.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-22",
    root: catalog,
    files: [
      "src/Confirm/ConfirmChanged.rules.ts",
      "src/Confirm/ConfirmPlanStore.port.ts",
      "src/Confirm/ConfirmPress.rules.ts",
      "src/Confirm/ConfirmStillSaving.rejection.ts",
      "src/Draft/DraftAccess.rules.ts",
      "src/Draft/ImportBatchStore.memory.ts",
      "src/Draft/ImportReview.query.ts",
      "src/Draft/ImportReviewItems.query.ts",
      "src/Draft/ReviewAnswer.rules.ts",
      "src/Draft/WholeReview.rules.ts",
      "src/Import/TakeBackHistory.rules.ts",
      "src/Import/events/ActWithdrawn.event.ts",
      "src/Import/events/ColumnMatched.event.ts",
      "src/Import/events/ImportTakenBack.event.ts",
      "src/Import/events/SuggestionPassEnded.event.ts",
      "src/Import/events/SuggestionRecorded.event.ts",
      "src/Review/Review.rejection.ts",
      "src/Review/Undoing.transition.ts",
      "src/Review/UndoingGroup.decision.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-23",
    root: catalog,
    files: [
      "src/Assistant/values/ViewReading.value.ts",
      "src/Confirm/values/ConfirmHeld.value.ts",
      "src/Confirm/values/ConfirmReplacement.value.ts",
      "src/Confirm/values/ExpiringConfirmPlan.value.ts",
      "src/Confirm/values/Sentence.value.ts",
      "src/Confirm/values/StagedConfirmPlan.value.ts",
      "src/Confirm/values/StagedReplacement.value.ts",
      "src/Import/commands/AuthorizeConfirmPlanExpiry.command.ts",
      "src/Import/commands/EndSuggestionPass.command.ts",
      "src/Import/commands/ExpireSuggestionPass.command.ts",
      "src/Import/commands/ImportCommand.union.ts",
      "src/Import/commands/MarkItemsTakenBack.command.ts",
      "src/Import/commands/RemoveImport.command.ts",
      "src/Import/commands/WithdrawAct.command.ts",
      "src/Item/ItemSearch.rules.ts",
      "src/Item/commands/CreateItem.command.ts",
      "src/Item/commands/EditItem.command.ts",
      "src/Row/values/Undone.value.ts",
      "src/Upload/UploadDeadline.policy.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-24",
    root: catalog,
    files: [
      "src/Answer/values/ModelQuestion.value.ts",
      "src/Assistant/TableView.rules.ts",
      "src/Catalog.handlers.ts",
      "src/Catalog.ports.ts",
      "src/Catalog.rules.ts",
      "src/CatalogRows.memory.ts",
      "src/CommandText.rules.ts",
      "src/Import/commands/ConfirmImport.command.ts",
      "src/Import/commands/MatchColumn.command.ts",
      "src/Import/commands/ReopenImport.command.ts",
      "src/Import/commands/TakeBackImport.command.ts",
      "src/Reading/values/CsvFormat.value.ts",
      "src/Reading/values/SheetChoiceReason.value.ts",
      "src/Review/commands/UndoGroup.command.ts",
      "src/Staging/Staging.decision.ts",
      "src/Staging/Staging.rules.ts",
      "src/Staging/Staging.transition.ts",
      "src/Staging/UploadActivity.rules.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-25",
    root: catalog,
    files: [
      "src/Draft/DraftReview.rules.ts",
      "src/Draft/DraftStore.port.ts",
      "src/Draft/ImportActivity.rules.ts",
      "src/Draft/ImportActs.stream.ts",
      "src/Draft/ImportBatchStore.port.ts",
      "src/Draft/ImportBatches.projection.ts",
      "src/Draft/ImportOutcomes.query.ts",
      "src/Draft/ImportResultCounts.query.ts",
      "src/Draft/ImportResultStore.port.ts",
      "src/Draft/ModelLineStore.memory.ts",
      "src/Draft/ModelLineStore.port.ts",
      "src/Draft/MyStepUnder.query.ts",
      "src/Draft/MySteps.query.ts",
      "src/Item/ItemText.schema.ts",
      "src/Item/TakeBackItems.saga.ts",
      "src/Review/CellRules.rules.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-26",
    root: catalog,
    files: [
      "src/Confirm/ConfirmDigest.rules.ts",
      "src/Draft/DraftStore.memory.ts",
      "src/Import/Import.rejection.ts",
      "src/Import/ImportHistoryWriter.projection.ts",
      "src/Import/ImportNoticeRecipient.view.ts",
      "src/Import/ImportStatus.view.ts",
      "src/Import/TeamChannel.external.ts",
      "src/Import/TeamChannelSetting.port.ts",
      "src/Import/TellTheChannel.policy.ts",
      "src/Import/TellTheChannelWhenWritten.policy.ts",
      "src/Import/WrittenNotice.rules.ts",
      "src/Import/values/OutcomeWord.value.ts",
      "src/values/LevelState.value.ts",
      "src/values/PlannedRow.value.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-27",
    root: catalog,
    files: [
      "src/Catalog.api.ts",
      "src/Catalog.memory.ts",
      "src/Catalog.model.ts",
      "src/CatalogMember.api.ts",
      "src/CatalogServer.api.ts",
      "src/Import/events/ConfirmPlanFenced.event.ts",
      "src/Import/events/GroupCounted.event.ts",
      "src/Import/events/ImportReopened.event.ts",
      "src/Words.rules.ts",
      "src/internal/memoryState.ts",
      "src/values/Below.value.ts",
      "src/values/ConfirmPlan.value.ts",
      "src/values/Flags.value.ts",
      "src/values/FlagsText.value.ts",
      "src/values/ImportKey.id.ts",
      "src/values/Label.value.ts",
      "src/values/Level.value.ts",
      "src/values/ModelAvailability.value.ts",
      "src/values/RowKey.id.ts",
      "src/values/Rows.value.ts",
      "src/values/SpreadsheetTable.value.ts",
      "src/values/Step.value.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-28",
    root: catalog,
    files: [
      "src/Comparison/ApplyOutcome.rules.ts",
      "src/Comparison/ChangeLog.memory.ts",
      "src/Comparison/ChangeLog.port.ts",
      "src/Comparison/ComparisonCopy.memory.ts",
      "src/Comparison/ComparisonCopy.port.ts",
      "src/Comparison/Reconciliation.memory.ts",
      "src/Comparison/Reconciliation.port.ts",
      "src/Comparison/Reconciliation.rules.ts",
      "src/Comparison/Relay.rules.ts",
      "src/Comparison/ShapeScope.memory.ts",
      "src/Comparison/ShapeScope.port.ts",
      "src/Comparison/UnreadableItem.rejection.ts",
      "src/Comparison/values/ApplyOutcome.value.ts",
      "src/Comparison/values/ComparisonScope.value.ts",
      "src/Comparison/values/CopyProgress.value.ts",
      "src/Comparison/values/LogPage.value.ts",
      "src/Comparison/values/Reconciled.value.ts",
      "src/Comparison/values/RelayOutcome.value.ts",
      "src/internal/cutOf.ts",
      "src/internal/rowsWithinLimit.ts",
      "src/internal/idPage.ts"
    ]
  }),
  FallowGroup.make({
    id: "catalog-29",
    root: catalog,
    files: [
      "src/Delivery/ChoiceCommand.rules.ts",
      "src/Delivery/ChoiceDelivery.rules.ts",
      "src/Delivery/ColumnPick.rules.ts",
      "src/Delivery/DraftSharing.rules.ts",
      "src/Delivery/ReviewBasis.rules.ts",
      "src/Delivery/TakeBack.rules.ts",
      "src/Delivery/UnseenChange.rules.ts",
      "src/Delivery/UploadAttempts.memory.ts",
      "src/Delivery/UploadAttempts.port.ts",
      "src/Delivery/values/CancelAnswer.value.ts",
      "src/Delivery/values/ChoiceBuild.value.ts",
      "src/Delivery/values/ChoiceDelivery.value.ts",
      "src/Delivery/values/ChoiceHold.value.ts",
      "src/Delivery/values/ChoiceRefusal.value.ts",
      "src/Delivery/values/ConfirmBlock.value.ts",
      "src/Delivery/values/FrozenCommand.value.ts",
      "src/Delivery/values/NextDelivery.value.ts",
      "src/Delivery/values/SendAnswer.value.ts",
      "src/Delivery/values/SharedDraft.value.ts",
      "src/Delivery/values/Sharing.value.ts",
      "src/Delivery/values/UploadAttempt.value.ts",
      "src/Delivery/values/WithdrawalAnswer.value.ts",
      "src/Draft/values/ImportReviewRead.value.ts"
    ]
  }),
  FallowGroup.make({
    id: "usage-1",
    root: usage,
    files: ["src/Allowance/AllowanceDays.view.ts"]
  }),
  FallowGroup.make({
    id: "usage-2",
    root: usage,
    files: ["src/Allowance/events/CallTaken.event.ts", "src/Allowance/events/DayClosed.event.ts"]
  }),
  FallowGroup.make({
    id: "usage-3",
    root: usage,
    files: [
      "src/Actor/Actor.context.ts",
      "src/Actor/Session.middleware.ts",
      "src/Allowance/Allowance.aggregate.ts",
      "src/Allowance/Allowance.rejection.ts",
      "src/Allowance/Allowance.state.ts",
      "src/Allowance/Allowance.transition.ts",
      "src/Allowance/AllowanceLeft.rules.ts",
      "src/Allowance/AllowanceToday.view.ts",
      "src/Allowance/CloseDays.rules.ts",
      "src/Allowance/ForgetAllowance.rewrite.ts",
      "src/Allowance/UsageRecords.view.ts",
      "src/Allowance/commands/AllowanceCommand.union.ts",
      "src/Allowance/commands/CloseDay.command.ts",
      "src/Allowance/commands/TakeCall.command.ts",
      "src/Allowance/events/AllowanceEvent.union.ts",
      "src/Usage.api.ts",
      "src/Usage.model.ts",
      "src/UsageMember.api.ts",
      "src/internal/identity.ts"
    ]
  })
]

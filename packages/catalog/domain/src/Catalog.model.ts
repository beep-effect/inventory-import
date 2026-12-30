/**
 * The catalog's model, as far as it is built: an upload on its way, and the review of the import it becomes, with an
 * act on a group of rows decided as one unit. One instance per upload, which a deadline ends when nobody finishes or
 * cancels it, and the decision that makes an upload an import in one write. The import's lifecycle, one instance per
 * decided row, one per act on a group, the four decisions that record an act on the import and on a row or a group,
 * and the rules that hold across them; and one instance per item, which
 * no command of the review reaches yet (a saga sends its commands, at its own item), with `ItemRows`, which writes each
 * item's events into a store. Nothing is hosted and nothing is stored: the screens and the server run on D1 as before,
 * and this model runs in memory under its stories and under Verify, `ItemRows` on its in-memory twin. The one thing
 * not to break: a rule over every instance at once (a model invariant) is searched over short sequences and never
 * proved, and a `sometimes` rule says only that one sequence gets there, so nothing here may be said to be proved of
 * either.
 *
 * **Details**
 *
 * The model is a listing: its relations, invariants and `sometimes` rules are named here and written in
 * `Catalog.rules.ts`, where the lock reads their text.
 *
 * @packageDocumentation
 */

import type * as Context from "effect/Context"
import * as Layer from "effect/Layer"
import type { WorkflowEngine } from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"
import type * as Model from "@alchemy.run/domain/Model"

import type { NoticeRecipients } from "@inventory/kernel/NoticeRecipients"
import type { SessionLookup } from "@inventory/kernel/SessionLookup"

import type { CallAllowance } from "./Answer/CallAllowance.external.ts"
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
  ASuggestionPassCanEnd,
  AnActCanBeWithdrawn,
  AnImportCanBeConfirmed,
  AnImportCanBeRemoved,
  AnImportCanBeReopened,
  AnImportCanBeStaged,
  AnImportCanBeTakenBack,
  AnImportIsOfItsUploadsOrganization,
  AnImportsItemsCanBeWritten,
  AnItemCanBeCreated,
  AnItemCanBeEdited,
  AnItemCanBeRemoved,
  AnItemCanBeReplaced,
  AnItemCanBeRestored,
  AnUploadCanBeBegun,
  AnUploadCanBeDiscarded,
  AnUploadCanExpire,
  EveryUploadEnds,
  NoGroupActIsLaterThanTheImportsLast,
  NoGroupInForceIsLaterThanTheLastInForce,
  NoRowAndGroupHoldTheSameChange,
  NoTwoGroupsHoldTheSameChange,
  NoTwoRowsHoldTheSameChange,
  TheLastGroupInForceIsInForce
} from "./Catalog.rules.ts"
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
import { ImportReviewItems, ImportReviewItemsLive } from "./Draft/ImportReviewItems.query.ts"
import { MyStepUnder, MyStepUnderLive } from "./Draft/MyStepUnder.query.ts"
import { MySteps, MyStepsLive } from "./Draft/MySteps.query.ts"
import { ForgetGroup } from "./Group/ForgetGroup.rewrite.ts"
import { Group } from "./Group/Group.aggregate.ts"
import { CatalogRecords } from "./Import/CatalogRecords.view.ts"
import { ForgetImport } from "./Import/ForgetImport.rewrite.ts"
import { Import } from "./Import/Import.aggregate.ts"
import { ImportChanges, ImportChangesLive } from "./Import/ImportChanges.query.ts"
import { ImportHistory, ImportHistoryLive } from "./Import/ImportHistory.stream.ts"
import { ImportHistoryWriter, ImportHistoryWriterLive } from "./Import/ImportHistoryWriter.projection.ts"
import type { ImportListStore } from "./Import/ImportListStore.port.ts"
import type { ImportMailer } from "./Import/ImportMailer.external.ts"
import { ImportNoticeRecipient } from "./Import/ImportNoticeRecipient.view.ts"
import { ImportStatus, ImportStatusLive } from "./Import/ImportStatus.view.ts"
import { ItemsSettled, ItemsSettledLive } from "./Import/ItemsSettled.view.ts"
import { MailOnConfirm, MailOnConfirmLive } from "./Import/MailOnConfirm.policy.ts"
import { PastImports, PastImportsLive } from "./Import/PastImports.query.ts"
import { TakeBackPreview, TakeBackPreviewLive } from "./Import/TakeBackPreview.query.ts"
import type { TakeBackPreviewStore } from "./Import/TakeBackPreviewStore.port.ts"
import type { TeamChannel } from "./Import/TeamChannel.external.ts"
import type { TeamChannelSetting } from "./Import/TeamChannelSetting.port.ts"
import { TellTheChannel, TellTheChannelLive } from "./Import/TellTheChannel.policy.ts"
import { TellTheChannelWhenWritten, TellTheChannelWhenWrittenLive } from "./Import/TellTheChannelWhenWritten.policy.ts"
import { CreateItems, CreateItemsLive } from "./Item/CreateItems.saga.ts"
import { ForgetItem } from "./Item/ForgetItem.rewrite.ts"
import type { HeldItems } from "./Item/HeldItems.port.ts"
import { Item } from "./Item/Item.aggregate.ts"
import { ItemFacets, ItemFacetsLive } from "./Item/ItemFacets.query.ts"
import type { ItemPages } from "./Item/ItemPages.port.ts"
import type { ItemRowStore } from "./Item/ItemRowStore.port.ts"
import { ItemRows, ItemRowsLive } from "./Item/ItemRows.projection.ts"
import { ItemsBySku, ItemsBySkuLive } from "./Item/ItemsBySku.query.ts"
import { ItemsPage, ItemsPageLive } from "./Item/ItemsPage.query.ts"
import { TakeBackItems, TakeBackItemsLive } from "./Item/TakeBackItems.saga.ts"
import { TakeBackItemsOnTakenBack, TakeBackItemsOnTakenBackLive } from "./Item/TakeBackItemsOnTakenBack.policy.ts"
import { WriteOnConfirm, WriteOnConfirmLive } from "./Item/WriteOnConfirm.policy.ts"
import { Deciding } from "./Review/Deciding.decision.ts"
import { DecidingGroup } from "./Review/DecidingGroup.decision.ts"
import { Undoing } from "./Review/Undoing.decision.ts"
import { UndoingGroup } from "./Review/UndoingGroup.decision.ts"
import { ForgetRow } from "./Row/ForgetRow.rewrite.ts"
import { Row } from "./Row/Row.aggregate.ts"
import { Staging } from "./Staging/Staging.decision.ts"
import type { Decider } from "./Suggestion/Decider.external.ts"
import type { DeciderStatus } from "./Suggestion/DeciderStatus.external.ts"
import { SuggestOnAsk, SuggestOnAskLive } from "./Suggestion/SuggestOnAsk.policy.ts"
import type { Suggester } from "./Suggestion/Suggester.external.ts"
import type { SuggesterStatus } from "./Suggestion/SuggesterStatus.external.ts"
import { SuggestionDeadline, SuggestionDeadlineLive } from "./Suggestion/SuggestionDeadline.policy.ts"
import { SuggestionPass, SuggestionPassLive } from "./Suggestion/SuggestionPass.saga.ts"
import type { SuggestionStore } from "./Suggestion/SuggestionStore.port.ts"
import { ForgetUpload } from "./Upload/ForgetUpload.rewrite.ts"
import { Upload } from "./Upload/Upload.aggregate.ts"
import { UploadDeadline, UploadDeadlineLive } from "./Upload/UploadDeadline.policy.ts"
import { UploadPieces, UploadPiecesLive } from "./Upload/UploadPieces.projection.ts"
import { $I } from "./internal/identity.ts"

/**
 * The catalog: the review of an import, its rows, the acts on groups of them, and the acts on each
 *
 * **Details**
 *
 * Today the model is an upload and the review of the import it becomes: four aggregates (`Upload`, `Import`, `Row`,
 * `Group`), the decision that finishes an upload and stages its import together (`Staging`), and the four decisions
 * that record an act on the import and on a row or a group. `Item` is beside them: each item decides its own create,
 * replace, restore, removal and edit, and no rule of the model ties an item to an import yet. Its three relations are
 * proved. Its invariants are searched over short sequences and never proved, `EveryUploadEnds` is searched where
 * every sequence ends up and never proved, and each `sometimes` rule says only that one sequence records that
 * command's event.
 *
 * @category models
 */
export class Catalog extends Domain.Model(
  "Catalog",
  {
    aggregates: [Import, Row, Group, Item, Upload],
    decisions: [Staging, Deciding, Undoing, DecidingGroup, UndoingGroup],
    rewrites: [ForgetRow, ForgetGroup, ForgetItem, ForgetImport, ForgetUpload],
    views: [CatalogRecords, ImportStatus, ImportNoticeRecipient, ItemsSettled],
    streams: [ImportActs, ImportHistory],
    projections: [ItemRows, DraftRows, ImportBatches, UploadPieces, ImportHistoryWriter],
    sagas: [CreateItems, TakeBackItems, SuggestionPass],
    policies: [
      WriteOnConfirm,
      TakeBackItemsOnTakenBack,
      SuggestOnAsk,
      SuggestionDeadline,
      UploadDeadline,
      TellTheChannel,
      TellTheChannelWhenWritten,
      MailOnConfirm
    ],
    queries: [
      ImportReview,
      ImportReviewItems,
      MySteps,
      MyStepUnder,
      ImportResultCounts,
      ImportOutcomes,
      TakeBackPreview,
      ItemsPage,
      ItemFacets,
      ItemsBySku,
      PastImports,
      ImportChanges
    ],
    relations: {
      ARowBelongsToItsImportsOrganization: Domain.Relation({
        over: { life: Import, row: Row },
        holds: ARowBelongsToItsImportsOrganization
      }),
      AGroupBelongsToItsImportsOrganization: Domain.Relation({
        over: { life: Import, group: Group },
        holds: AGroupBelongsToItsImportsOrganization
      }),
      AnImportIsOfItsUploadsOrganization: Domain.Relation({
        over: { upload: Upload, life: Import },
        holds: AnImportIsOfItsUploadsOrganization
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
    eventually: {
      EveryUploadEnds
    },
    sometimes: {
      AnUploadCanBeBegun,
      AnUploadCanBeDiscarded,
      AnUploadCanExpire,
      AnImportCanBeStaged,
      AColumnCanBeMatched,
      AnActCanBeWithdrawn,
      ASuggestionCanBeRecorded,
      ASuggestionPassCanEnd,
      AnImportCanBeConfirmed,
      AnImportsItemsCanBeWritten,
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
      AnItemCanBeRemoved,
      AnItemCanBeEdited
    }
  },
  $I.named("Catalog", {
    description: "The catalog: the review of an import, its rows, the acts on groups of them, and the acts on each"
  })
) {}

/**
 * The ports the model's own blocks may require when their Layers are built: the member record (`SessionLookup`, which
 * every guarded read and query asks), the draft's rows (`DraftStore`), the item rows (`ItemRowStore`), the staged
 * confirm plans (`ConfirmPlanStore`), what an import's confirms wrote that a take-back reaches (`HeldItems`), and
 * what each confirm and take-back did, which `ImportBatches` writes (`ImportBatchStore`) and the Result step's two
 * queries read (`ImportResultStore`), and what a take-back would do now, which `TakeBackPreview` reads
 * (`TakeBackPreviewStore`), and the Items page's reads of the rows `ItemRows` writes, which `ItemsPage`, `ItemFacets`
 * and `ItemsBySku` ask (`ItemPages`), the lists of confirmed imports and of the values imports wrote, which
 * `PastImports` and `ImportChanges` read (`ImportListStore`), and what a suggestion pass calls: where suggestions are
 * kept (`SuggestionStore`), the model that suggests (`Suggester`), whether it can be asked (`SuggesterStatus`),
 * the scorer (`Decider`), whether it can be asked (`DeciderStatus`), the day's allowance of calls (`CallAllowance`),
 * and what the import mail needs: who receives it (`NoticeRecipients`) and its sender (`ImportMailer`). A host gives
 * these dependencies. The model supplies its own aggregates, views and streams.
 * The HTTP handlers that stay have their own ports, `CatalogPorts` in `Catalog.ports.ts`, checked by `handlersOf`.
 *
 * @category services
 */
export type CatalogModelPorts =
  | SessionLookup
  | DraftStore
  | ItemRowStore
  | ConfirmPlanStore
  | HeldItems
  | ImportBatchStore
  | ImportResultStore
  | TakeBackPreviewStore
  | ItemPages
  | ImportListStore
  | SuggestionStore
  | Context.Service.Identifier<typeof Suggester>
  | Context.Service.Identifier<typeof SuggesterStatus>
  | Context.Service.Identifier<typeof Decider>
  | Context.Service.Identifier<typeof DeciderStatus>
  | Context.Service.Identifier<typeof CallAllowance>
  | Context.Service.Identifier<typeof TeamChannel>
  | TeamChannelSetting
  | NoticeRecipients
  | Context.Service.Identifier<typeof ImportMailer>

/**
 * What `Catalog.layer` asks of its handlers: the `toLayer` of each projection and query and the `validate` of each
 * guarded view and stream (`HandledBy`, `node_modules/@alchemy.run/domain/src/Model.ts:481-495`), read from the model
 * itself, so a block added to `Catalog` and not to `CatalogHandlers` is a type error there.
 *
 * @category services
 */
export type CatalogHandled =
  typeof Catalog extends Model.ModelClass<string, infer _Provided, infer Handled, infer _Parts> ? Handled : never

/**
 * What `Catalog.layer` gives the handlers while they are built: a client of each aggregate and decision, and a host of
 * each view, stream, projection and query. The library takes these out of what the model's Layer requires
 * (`node_modules/@alchemy.run/domain/src/Model.ts:277-284`).
 *
 * @category services
 */
export type CatalogHosted =
  typeof Catalog extends Model.ModelClass<string, infer Provided, infer _Handled, infer _Parts> ? Provided : never

/**
 * What the model's blocks need to be hosted, merged: the validators of `ImportStatus`, `ItemsSettled`, `ImportActs` and `ImportHistory`, the handlers
 * of its projections and queries, the confirm's policy and writer, and the take-back's policy and walk. A host gives
 * the plan store, the held items and the batch and result stores beside the draft and item stores, plus its workflow
 * engine, the external systems a suggestion pass uses and the team's channel for import notices. Its type is
 * the check: `Catalog.layer` leaves what its handlers require free, so a handler that yields a service outside
 * `CatalogModelPorts` and the model's own blocks (a driver, SQL, another context's service) does not type-check here.
 *
 * @category layers
 */
export const CatalogHandlers: Layer.Layer<CatalogHandled, never, CatalogModelPorts | CatalogHosted | WorkflowEngine> =
  Layer.mergeAll(
    ImportStatusLive,
    ItemsSettledLive,
    ImportActsLive,
    ImportHistoryLive,
    ItemRowsLive,
    DraftRowsLive,
    ImportBatchesLive,
    ImportHistoryWriterLive,
    ImportReviewLive,
    ImportReviewItemsLive,
    MyStepsLive,
    MyStepUnderLive,
    ImportResultCountsLive,
    ImportOutcomesLive,
    TakeBackPreviewLive,
    ItemsPageLive,
    ItemFacetsLive,
    ItemsBySkuLive,
    PastImportsLive,
    ImportChangesLive,
    CreateItemsLive,
    WriteOnConfirmLive,
    TakeBackItemsLive,
    TakeBackItemsOnTakenBackLive,
    TellTheChannelLive,
    TellTheChannelWhenWrittenLive,
    MailOnConfirmLive,
    SuggestionPassLive,
    SuggestOnAskLive,
    SuggestionDeadlineLive,
    UploadDeadlineLive,
    UploadPiecesLive
  )

/**
 * All catalog table declarations, keyed by their SQL names.
 *
 * @packageDocumentation
 */

import { confirmPlan } from "../ConfirmPlan.table.ts"
import { confirmPlanPiece } from "../ConfirmPlanPiece.table.ts"
import { importBatch } from "../ImportBatch.table.ts"
import { importBatchRow } from "../ImportBatchRow.table.ts"
import { importChange } from "../ImportChange.table.ts"
import { importChangeRow } from "../ImportChangeRow.table.ts"
import { importChunk } from "../ImportChunk.table.ts"
import { importDecision } from "../ImportDecision.table.ts"
import { importDecisionHistory } from "../ImportDecisionHistory.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importDraftFact } from "../ImportDraftFact.table.ts"
import { importDraftTakenBack } from "../ImportDraftTakenBack.table.ts"
import { importFileRow } from "../ImportFileRow.table.ts"
import { importLineRow } from "../ImportLineRow.table.ts"
import { importOutcome } from "../ImportOutcome.table.ts"
import { importOutcomeRow } from "../ImportOutcomeRow.table.ts"
import { importReplaced } from "../ImportReplaced.table.ts"
import { importSuggestion } from "../ImportSuggestion.table.ts"
import { importUpload } from "../ImportUpload.table.ts"
import { importUploadChunk } from "../ImportUploadChunk.table.ts"
import { importWriteList } from "../ImportWriteList.table.ts"
import { item } from "../Item.table.ts"
import { itemRow } from "../ItemRow.table.ts"
import { itemRowCopy } from "../ItemRowCopy.table.ts"
import { projectionMarker } from "../ProjectionMarker.table.ts"
import { teamChannel } from "../TeamChannel.table.ts"

/**
 * The stored tables keyed by the names of their row codecs.
 *
 * @category constants
 */
export const catalogTables = {
  teamChannel,
  importUpload,
  importUploadChunk,
  importDraft,
  importChunk,
  importDecision,
  importSuggestion,
  importBatch,
  importOutcome,
  importChange,
  importWriteList,
  item,
  importReplaced,
  projectionMarker,
  importDraftFact,
  importDecisionHistory,
  importDraftTakenBack,
  itemRow,
  itemRowCopy,
  confirmPlan,
  confirmPlanPiece,
  importFileRow,
  importBatchRow,
  importOutcomeRow,
  importChangeRow,
  importLineRow
}

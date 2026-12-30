/**
 * All catalog table declarations, keyed by their SQL names.
 *
 * @packageDocumentation
 */

import { changeLogEntry } from "../ChangeLogEntry.table.ts"
import { changeLogHead } from "../ChangeLogHead.table.ts"
import { confirmPlan } from "../ConfirmPlan.table.ts"
import { confirmPlanPiece } from "../ConfirmPlanPiece.table.ts"
import { importBatchRow } from "../ImportBatchRow.table.ts"
import { importChangeRow } from "../ImportChangeRow.table.ts"
import { importChunk } from "../ImportChunk.table.ts"
import { importDecision } from "../ImportDecision.table.ts"
import { importDecisionHistory } from "../ImportDecisionHistory.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importDraftFact } from "../ImportDraftFact.table.ts"
import { importDraftTakenBack } from "../ImportDraftTakenBack.table.ts"
import { importFileRow } from "../ImportFileRow.table.ts"
import { importLineRow } from "../ImportLineRow.table.ts"
import { importOutcomeRow } from "../ImportOutcomeRow.table.ts"
import { importSuggestion } from "../ImportSuggestion.table.ts"
import { importUpload } from "../ImportUpload.table.ts"
import { importUploadChunk } from "../ImportUploadChunk.table.ts"
import { itemRow } from "../ItemRow.table.ts"
import { itemRowCopy } from "../ItemRowCopy.table.ts"
import { projectionMarker } from "../ProjectionMarker.table.ts"
import { teamChannel } from "../TeamChannel.table.ts"
import { uploadAttempt } from "../UploadAttempt.table.ts"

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
  projectionMarker,
  importDraftFact,
  importDecisionHistory,
  importDraftTakenBack,
  itemRow,
  changeLogEntry,
  changeLogHead,
  itemRowCopy,
  confirmPlan,
  confirmPlanPiece,
  importFileRow,
  importBatchRow,
  importOutcomeRow,
  importChangeRow,
  importLineRow,
  uploadAttempt
}

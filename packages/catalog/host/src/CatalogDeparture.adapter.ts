/**
 * The catalog part of a single D1 departure batch. Child rows precede their parents, including
 * pending plans, upload pieces and projection markers.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { eq } from "drizzle-orm"

import { NoRows } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { OrganizationId } from "@inventory/kernel/Ids"

import { changeLogEntry } from "./ChangeLogEntry.table.ts"
import { changeLogHead } from "./ChangeLogHead.table.ts"
import { confirmPlan } from "./ConfirmPlan.table.ts"
import { confirmPlanPiece } from "./ConfirmPlanPiece.table.ts"
import { importBatchRow } from "./ImportBatchRow.table.ts"
import { importChangeRow } from "./ImportChangeRow.table.ts"
import { importChunk } from "./ImportChunk.table.ts"
import { importDecision } from "./ImportDecision.table.ts"
import { importDecisionHistory } from "./ImportDecisionHistory.table.ts"
import { importDraft } from "./ImportDraft.table.ts"
import { importDraftFact } from "./ImportDraftFact.table.ts"
import { importDraftTakenBack } from "./ImportDraftTakenBack.table.ts"
import { importFileRow } from "./ImportFileRow.table.ts"
import { importLineRow } from "./ImportLineRow.table.ts"
import { importOutcomeRow } from "./ImportOutcomeRow.table.ts"
import { importSuggestion } from "./ImportSuggestion.table.ts"
import { importUpload } from "./ImportUpload.table.ts"
import { importUploadChunk } from "./ImportUploadChunk.table.ts"
import { itemRow } from "./ItemRow.table.ts"
import { itemRowCopy } from "./ItemRowCopy.table.ts"
import { projectionMarker } from "./ProjectionMarker.table.ts"
import { teamChannel } from "./TeamChannel.table.ts"
import { uploadAttempt } from "./UploadAttempt.table.ts"

const inDeletionOrder = [
  confirmPlanPiece,
  confirmPlan,
  importDecisionHistory,
  importDecision,
  importSuggestion,
  importChunk,
  importDraftFact,
  importDraftTakenBack,
  importDraft,
  importUploadChunk,
  importUpload,
  uploadAttempt,
  importLineRow,
  importFileRow,
  importChangeRow,
  importBatchRow,
  importOutcomeRow,
  itemRowCopy,
  itemRow,
  // After `itemRow`: its delete trigger writes to both.
  changeLogEntry,
  changeLogHead,
  projectionMarker,
  teamChannel
] as const

/**
 * Make these statements part of the same guarded transaction that deletes the organization.
 *
 * @category constructors
 */
export const catalogDeparture = Effect.forEach(
  inDeletionOrder,
  (table) =>
    Drizzle.statement({
      Request: OrganizationId,
      Result: NoRows,
      build: ({ db, request }) => db.delete(table).where(eq(table.organizationId, request))
    }),
  { concurrency: 1 }
)

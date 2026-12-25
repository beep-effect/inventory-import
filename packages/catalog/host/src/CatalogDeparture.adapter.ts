/**
 * The catalog part of a single D1 departure batch. Child rows precede their parents, including
 * legacy drafts and replacements, pending plans, upload pieces and projection markers.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { eq } from "drizzle-orm"

import { NoRows } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { OrganizationId } from "@inventory/kernel/Ids"

import { confirmPlan } from "./ConfirmPlan.table.ts"
import { confirmPlanPiece } from "./ConfirmPlanPiece.table.ts"
import { importBatch } from "./ImportBatch.table.ts"
import { importBatchRow } from "./ImportBatchRow.table.ts"
import { importChange } from "./ImportChange.table.ts"
import { importChangeRow } from "./ImportChangeRow.table.ts"
import { importChunk } from "./ImportChunk.table.ts"
import { importDecision } from "./ImportDecision.table.ts"
import { importDecisionHistory } from "./ImportDecisionHistory.table.ts"
import { importDraft } from "./ImportDraft.table.ts"
import { importDraftFact } from "./ImportDraftFact.table.ts"
import { importDraftTakenBack } from "./ImportDraftTakenBack.table.ts"
import { importFileRow } from "./ImportFileRow.table.ts"
import { importLineRow } from "./ImportLineRow.table.ts"
import { importOutcome } from "./ImportOutcome.table.ts"
import { importOutcomeRow } from "./ImportOutcomeRow.table.ts"
import { importReplaced } from "./ImportReplaced.table.ts"
import { importSuggestion } from "./ImportSuggestion.table.ts"
import { importUpload } from "./ImportUpload.table.ts"
import { importUploadChunk } from "./ImportUploadChunk.table.ts"
import { importWriteList } from "./ImportWriteList.table.ts"
import { item } from "./Item.table.ts"
import { itemRow } from "./ItemRow.table.ts"
import { itemRowCopy } from "./ItemRowCopy.table.ts"
import { projectionMarker } from "./ProjectionMarker.table.ts"
import { teamChannel } from "./TeamChannel.table.ts"

const inDeletionOrder = [
  confirmPlanPiece,
  confirmPlan,
  importChange,
  importReplaced,
  item,
  importBatch,
  importDecisionHistory,
  importDecision,
  importSuggestion,
  importWriteList,
  importChunk,
  importOutcome,
  importDraftFact,
  importDraftTakenBack,
  importDraft,
  importUploadChunk,
  importUpload,
  importLineRow,
  importFileRow,
  importChangeRow,
  importBatchRow,
  importOutcomeRow,
  itemRowCopy,
  itemRow,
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

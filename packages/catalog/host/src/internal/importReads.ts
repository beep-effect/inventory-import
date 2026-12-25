/**
 * The import store's reads, each one statement through a Schema: a part of `ImportStore.adapter.ts`, which builds it
 * once and hands its statements to the parts that ask.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, desc, eq, exists, isNotNull, notExists, sql } from "drizzle-orm"

import { activity } from "@inventory/access-host/Activity.table"
import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { SavedDecisionRow } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
import { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { importBatch } from "../ImportBatch.table.ts"
import { importChange } from "../ImportChange.table.ts"
import { importChunk } from "../ImportChunk.table.ts"
import { importDecision } from "../ImportDecision.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importOutcome } from "../ImportOutcome.table.ts"
import { importReplaced } from "../ImportReplaced.table.ts"
import { importUpload } from "../ImportUpload.table.ts"
import { importUploadChunk } from "../ImportUploadChunk.table.ts"
import { item } from "../Item.table.ts"
import type { ImportStoreKit, Scope } from "./importKit.ts"
import { OutcomeRead } from "./importRows.ts"
import { StoredItemFromRow } from "./itemRow.ts"
import { itemSelection } from "./itemSelection.ts"
import { piece } from "./pieces.ts"
import { decodeStoredRows } from "./storage.ts"

/**
 * Every read the import store's parts and members share.
 *
 * @category constructors
 */
export const readsOf = (kit: ImportStoreKit) => {
  const { query, Scope, ChangeRow, BatchRow, DecisionJson, RowsJson } = kit

  // -- Reads ---------------------------------------------------------------------------------------------------

  // The JSON columns read under the names `Draft` gives their decoded values; `choicesJson` stays text, the guards' own.
  // Who confirmed and when are stamped in one statement, so they are read as one stamp: none for an import never
  // confirmed (`DraftStampJson`).
  const draftColumns = {
    id: importDraft.id,
    fileName: importDraft.fileName,
    head: importDraft.headJson,
    rowCount: importDraft.rowCount,
    status: importDraft.status,
    actorName: importDraft.actorName,
    createdAt: importDraft.createdAt,
    confirmed: sql<string | null>`CASE WHEN ${importDraft.importedAt} IS NULL THEN NULL
      ELSE json_object('by', ${importDraft.importedBy}, 'at', ${importDraft.importedAt}) END`,
    revision: importDraft.revision,
    needsAtStart: importDraft.needsAtStart,
    modelStaged: sql<number>`(${importDraft.draftUploadJson} IS NOT NULL)`,
    choicesJson: importDraft.choicesJson,
    moves: importDraft.movesJson,
    takenBack: importDraft.takenBackJson,
    takenBackFrom: importDraft.takenBackFrom
  }
  const draftOf = ({ org, id }: { readonly org: string; readonly id: string }) =>
    and(eq(importDraft.organizationId, org), eq(importDraft.id, id))
  const findDraft = SqlSchema.findOneOption({
    Request: Scope,
    Result: Draft,
    execute: (r) => query((db) => db.select(draftColumns).from(importDraft).where(draftOf(r)))
  })
  const findOpen = SqlSchema.findAll({
    Request: S.Struct({ org: OrganizationId, limit: S.Int }),
    Result: Draft,
    execute: ({ org, limit }) =>
      query((db) =>
        db
          .select(draftColumns)
          .from(importDraft)
          .where(and(eq(importDraft.organizationId, org), eq(importDraft.status, "Open")))
          // The order they were written in breaks a tie: no declared column holds it.
          .orderBy(desc(importDraft.createdAt), sql`rowid DESC`)
          .limit(limit)
      )
  })
  const countOpen = SqlSchema.findOne({
    Request: OrganizationId,
    Result: S.Struct({ n: S.Int }),
    execute: (org) =>
      query((db) =>
        db
          .select({ n: sql<number>`COUNT(*)` })
          .from(importDraft)
          .where(and(eq(importDraft.organizationId, org), eq(importDraft.status, "Open")))
      )
  })
  const findDecisions = SqlSchema.findAll({
    Request: Scope,
    Result: S.Struct({
      ...SavedDecisionRow.fields,
      decision: DecisionJson,
      savedAt: S.Int,
      lastSavedBy: S.OptionFromNullOr(S.String),
      lastSavedOn: S.Int
    }).pipe(
      S.decodeTo(S.toType(SavedDecisionRow), {
        decode: SchemaGetter.transform((row) => SavedDecisionRow.make(row)),
        encode: SchemaGetter.forbidden(() => "A decision is written by a save, never back into a read row")
      })
    ),
    execute: ({ org, id }) =>
      query((db) =>
        db
          .select({
            rowId: importDecision.rowId,
            decision: importDecision.decisionJson,
            author: importDecision.decidedByName,
            authorId: importDecision.decidedById,
            savedAt: importDecision.savedRevision,
            lastSavedBy: importDecision.lastSavedById,
            lastSavedOn: importDecision.lastSavedRevision
          })
          .from(importDecision)
          .where(and(eq(importDecision.organizationId, org), eq(importDecision.importId, id)))
      )
  })
  // How many saves have named a row of the draft: read before its rows, so a save that lands in between is seen.
  const findSaves = SqlSchema.findAll({
    Request: Scope,
    Result: S.Struct({ saves: S.Int }),
    execute: (r) => query((db) => db.select({ saves: importDraft.saves }).from(importDraft).where(draftOf(r)))
  })
  // A value counts as taken back when its confirm was taken back and the item it went into is gone with it, or,
  // for a replace, was put back as it was; an item that was kept because someone had changed it still holds it.
  const selectChanges = SqlSchema.findAll({
    Request: OrganizationId,
    Result: S.Unknown,
    execute: (org) =>
      query((db) => {
        const takenBack = and(
          isNotNull(importBatch.takeBackId),
          notExists(
            db
              .select({ one: sql`1` })
              .from(item)
              .where(
                and(
                  eq(item.organizationId, importChange.organizationId),
                  eq(item.batchId, importChange.batchId),
                  eq(item.sourceRow, importChange.rowNumber),
                  eq(item.sourcePart, importChange.part)
                )
              )
          ),
          notExists(
            db
              .select({ one: sql`1` })
              .from(importReplaced)
              .where(
                and(
                  eq(importReplaced.organizationId, importChange.organizationId),
                  eq(importReplaced.batchId, importChange.batchId),
                  eq(importReplaced.sourceRow, importChange.rowNumber),
                  eq(importReplaced.sourcePart, importChange.part),
                  eq(importReplaced.restored, 0)
                )
              )
          )
        )
        return db
          .select({
            importId: importChange.importId,
            fileName: importDraft.fileName,
            rowNumber: importChange.rowNumber,
            sku: importChange.sku,
            field: importChange.field,
            from: importChange.fromValue,
            to: importChange.toValue,
            source: importChange.source,
            decidedBy: importChange.decidedBy,
            decidedByName: importChange.decidedByName,
            how: importChange.how,
            basis: importChange.basis,
            basisFormat: importChange.basisFormat,
            confidence: importChange.confidence,
            createdAt: importChange.createdAt,
            part: importChange.part,
            takenBack: sql<number>`(${takenBack})`
          })
          .from(importChange)
          .innerJoin(
            importDraft,
            and(eq(importDraft.organizationId, importChange.organizationId), eq(importDraft.id, importChange.importId))
          )
          .innerJoin(
            importBatch,
            and(eq(importBatch.organizationId, importChange.organizationId), eq(importBatch.id, importChange.batchId))
          )
          .where(eq(importChange.organizationId, org))
          .orderBy(desc(importChange.createdAt), importChange.rowNumber, importChange.part, importChange.field)
          .limit(5000)
      })
  })
  const decodeChanges = decodeStoredRows({ row: ChangeRow, step: "Imports.changes" })
  const findChanges = (organization: OrganizationId) => decodeChanges(selectChanges(organization))
  const findChunks = SqlSchema.findAll({
    Request: Scope,
    Result: S.Struct({ rowsJson: RowsJson }),
    execute: ({ org, id }) =>
      query((db) =>
        db
          .select({ rowsJson: importChunk.rowsJson })
          .from(importChunk)
          .where(and(eq(importChunk.organizationId, org), eq(importChunk.importId, id)))
          .orderBy(importChunk.seq)
      )
  })
  const selectOutcomes = SqlSchema.findAll({
    Request: Scope,
    Result: S.Unknown,
    execute: ({ org, id }) =>
      query((db) =>
        db
          .select({
            rowNumber: importOutcome.rowNumber,
            part: importOutcome.part,
            sku: importOutcome.sku,
            name: importOutcome.name,
            outcome: importOutcome.outcome,
            reason: importOutcome.reason,
            reasonFormat: importOutcome.reasonFormat,
            decidedBy: importOutcome.decidedBy,
            decidedByName: importOutcome.decidedByName
          })
          .from(importOutcome)
          .where(and(eq(importOutcome.organizationId, org), eq(importOutcome.importId, id)))
          .orderBy(importOutcome.rowNumber, importOutcome.part)
      )
  })
  const decodeOutcomes = decodeStoredRows({ row: OutcomeRead, step: "Imports.outcomes" })
  const findOutcomes = (scope: Scope) => decodeOutcomes(selectOutcomes(scope))
  const findItems = SqlSchema.findAll({
    Request: OrganizationId,
    Result: StoredItemFromRow,
    execute: (org) =>
      query((db) => db.select(itemSelection).from(item).where(eq(item.organizationId, org)).orderBy(item.sku))
  })
  const findCreatedRows = SqlSchema.findAll({
    Request: Scope,
    Result: S.Struct({ rowNumber: S.Int, part: S.Int }),
    execute: ({ org, id }) =>
      query((db) =>
        db
          .select({ rowNumber: importOutcome.rowNumber, part: importOutcome.part })
          .from(importOutcome)
          .where(
            and(
              eq(importOutcome.organizationId, org),
              eq(importOutcome.importId, id),
              eq(importOutcome.outcome, "Created")
            )
          )
          .orderBy(importOutcome.rowNumber, importOutcome.part)
      )
  })
  const findStored = SqlSchema.findAll({
    Request: S.Struct({ org: OrganizationId, keys: piece(S.String) }),
    Result: StoredItemFromRow,
    execute: ({ org, keys }) =>
      query((db) =>
        db
          .select(itemSelection)
          .from(item)
          .where(
            and(
              eq(item.organizationId, org),
              // One bound value for a piece of keys, read back by SQLite's json_each.
              sql`${item.skuKey} IN (SELECT value FROM json_each(${keys}))`
            )
          )
      )
  })
  const findBatches = SqlSchema.findAll({
    Request: Scope,
    Result: BatchRow,
    execute: ({ org, id }) =>
      query((db) =>
        db
          .select({
            id: importBatch.id,
            confirmedByName: importBatch.confirmedByName,
            confirmedAt: importBatch.confirmedAt,
            created: importBatch.created,
            updated: importBatch.updated,
            already: importBatch.already,
            notImported: importBatch.notImported,
            takenBackByName: importBatch.takenBackByName,
            takenBackAt: importBatch.takenBackAt,
            takeBackId: importBatch.takeBackId,
            removed: importBatch.removed,
            restored: importBatch.restored,
            kept: importBatch.kept,
            takenBackLate: importBatch.takenBackLate,
            confirmedLate: exists(
              db
                .select({ one: sql`1` })
                .from(activity)
                .where(
                  and(
                    eq(activity.organizationId, importBatch.organizationId),
                    eq(activity.pressId, importBatch.id),
                    eq(activity.action, "FinishedImport")
                  )
                )
            )
              .mapWith(Number)
              .as("confirmedLate")
          })
          .from(importBatch)
          .where(and(eq(importBatch.organizationId, org), eq(importBatch.importId, id)))
          // The order they were written in breaks a tie: no declared column holds it.
          .orderBy(importBatch.confirmedAt, sql`rowid`)
      )
  })
  const findUploadRow = SqlSchema.findOneOption({
    Request: S.Struct({ org: OrganizationId, actor: MemberId, id: S.String }),
    Result: Upload,
    execute: ({ org, actor, id }) =>
      query((db) =>
        db
          .select({
            id: importUpload.id,
            fileName: importUpload.fileName,
            headJson: importUpload.headJson,
            rowCount: importUpload.rowCount,
            chunkCount: importUpload.chunkCount
          })
          .from(importUpload)
          .where(and(eq(importUpload.organizationId, org), eq(importUpload.id, id), eq(importUpload.actorId, actor)))
      )
  })
  const findUploadChunks = SqlSchema.findAll({
    Request: Scope,
    Result: S.Struct({ seq: S.Int, rows: RowsJson }),
    execute: ({ org, id }) =>
      query((db) =>
        db
          .select({ seq: importUploadChunk.seq, rows: importUploadChunk.rowsJson })
          .from(importUploadChunk)
          .where(and(eq(importUploadChunk.organizationId, org), eq(importUploadChunk.uploadId, id)))
          .orderBy(importUploadChunk.seq)
      )
  })

  return {
    findDraft,
    findOpen,
    countOpen,
    findDecisions,
    findSaves,
    findChanges,
    findChunks,
    findOutcomes,
    findItems,
    findCreatedRows,
    findStored,
    findBatches,
    findUploadRow,
    findUploadChunks
  }
}

/**
 * What `readsOf` gives.
 *
 * @category models
 */
export type ImportReads = ReturnType<typeof readsOf>

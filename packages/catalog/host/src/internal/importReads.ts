/**
 * The import store's reads, each one statement through a Schema: a part of `ImportStore.adapter.ts`, which builds it
 * once and hands its statements to the parts that ask.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SqlSchema from "effect/sql/SqlSchema"

import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { SavedDecisionRow } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
import { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import type { ImportStoreKit, Scope } from "./importKit.ts"
import { OutcomeRead } from "./importRows.ts"
import { StoredItemFromRow, itemColumns } from "./itemRow.ts"
import { piece } from "./pieces.ts"
import { decodeStoredRows } from "./storage.ts"

/** Every read the import store's parts and members share. */
export const readsOf = (kit: ImportStoreKit) => {
  const { sql, Scope, ChangeRow, BatchRow, DecisionJson, RowsJson } = kit

  // -- Reads ---------------------------------------------------------------------------------------------------

  // The JSON columns read under the names `Draft` gives their decoded values; `choicesJson` stays text, the guards' own.
  // Who confirmed and when are stamped in one statement, so they are read as one stamp: none for an import never
  // confirmed (`DraftStampJson`).
  const draftColumns = sql`id, fileName, headJson AS head, rowCount, status, actorName, createdAt,
      CASE WHEN importedAt IS NULL THEN NULL ELSE json_object('by', importedBy, 'at', importedAt) END AS confirmed,
      revision, needsAtStart, (draftUploadJson IS NOT NULL) AS modelStaged, choicesJson, movesJson AS moves, takenBackJson AS takenBack, takenBackFrom`
  const findDraft = SqlSchema.findOneOption({
    Request: Scope,
    Result: Draft,
    execute: ({ org, id }) => sql`SELECT ${draftColumns} FROM importDraft WHERE organizationId = ${org} AND id = ${id}`
  })
  const findOpen = SqlSchema.findAll({
    Request: S.Struct({ org: OrganizationId, limit: S.Int }),
    Result: Draft,
    execute: ({ org, limit }) =>
      sql`SELECT ${draftColumns} FROM importDraft WHERE organizationId = ${org} AND status = 'Open'
          ORDER BY createdAt DESC, rowid DESC LIMIT ${limit}`
  })
  const countOpen = SqlSchema.findOne({
    Request: OrganizationId,
    Result: S.Struct({ n: S.Int }),
    execute: (org) => sql`SELECT COUNT(*) AS n FROM importDraft WHERE organizationId = ${org} AND status = 'Open'`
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
      sql`SELECT rowId, decisionJson AS decision, decidedByName AS author, decidedById AS authorId,
            savedRevision AS savedAt, lastSavedById AS lastSavedBy, lastSavedRevision AS lastSavedOn
          FROM importDecision WHERE organizationId = ${org} AND importId = ${id}`
  })
  // How many saves have named a row of the draft: read before its rows, so a save that lands in between is seen.
  const findSaves = SqlSchema.findAll({
    Request: Scope,
    Result: S.Struct({ saves: S.Int }),
    execute: ({ org, id }) => sql`SELECT saves FROM importDraft WHERE organizationId = ${org} AND id = ${id}`
  })
  // A value counts as taken back when its confirm was taken back and the item it went into is gone with it, or,
  // for a replace, was put back as it was; an item that was kept because someone had changed it still holds it.
  const selectChanges = SqlSchema.findAll({
    Request: OrganizationId,
    Result: S.Unknown,
    execute: (org) =>
      sql`SELECT c.importId, d.fileName, c.rowNumber, c.sku, c.field, c.fromValue AS "from", c.toValue AS "to",
            c.source, c.decidedBy, c.decidedByName, c.how, c.basis, c.basisFormat, c.confidence, c.createdAt,
            c.part, (b.takeBackId IS NOT NULL AND NOT EXISTS (SELECT 1 FROM item i
              WHERE i.organizationId = c.organizationId AND i.batchId = c.batchId AND i.sourceRow = c.rowNumber
                AND i.sourcePart = c.part)
              AND NOT EXISTS (SELECT 1 FROM importReplaced p
                WHERE p.organizationId = c.organizationId AND p.batchId = c.batchId AND p.sourceRow = c.rowNumber
                  AND p.sourcePart = c.part AND p.restored = 0)) AS takenBack
          FROM importChange c
          JOIN importDraft d ON d.organizationId = c.organizationId AND d.id = c.importId
          JOIN importBatch b ON b.organizationId = c.organizationId AND b.id = c.batchId
          WHERE c.organizationId = ${org} ORDER BY c.createdAt DESC, c.rowNumber, c.part, c.field LIMIT 5000`
  })
  const decodeChanges = decodeStoredRows({ row: ChangeRow, step: "Imports.changes" })
  const findChanges = (organization: OrganizationId) => decodeChanges(selectChanges(organization))
  const findChunks = SqlSchema.findAll({
    Request: Scope,
    Result: S.Struct({ rowsJson: RowsJson }),
    execute: ({ org, id }) =>
      sql`SELECT rowsJson FROM importChunk WHERE organizationId = ${org} AND importId = ${id} ORDER BY seq`
  })
  const selectOutcomes = SqlSchema.findAll({
    Request: Scope,
    Result: S.Unknown,
    execute: ({ org, id }) =>
      sql`SELECT rowNumber, part, sku, name, outcome, reason, reasonFormat, decidedBy, decidedByName FROM importOutcome
          WHERE organizationId = ${org} AND importId = ${id} ORDER BY rowNumber, part`
  })
  const decodeOutcomes = decodeStoredRows({ row: OutcomeRead, step: "Imports.outcomes" })
  const findOutcomes = (scope: Scope) => decodeOutcomes(selectOutcomes(scope))
  const findItems = SqlSchema.findAll({
    Request: OrganizationId,
    Result: StoredItemFromRow,
    execute: (org) => sql`SELECT ${itemColumns(sql)} FROM item WHERE organizationId = ${org} ORDER BY sku`
  })
  const findCreatedRows = SqlSchema.findAll({
    Request: Scope,
    Result: S.Struct({ rowNumber: S.Int, part: S.Int }),
    execute: ({ org, id }) =>
      sql`SELECT rowNumber, part FROM importOutcome
          WHERE organizationId = ${org} AND importId = ${id} AND outcome = 'Created' ORDER BY rowNumber, part`
  })
  const findStored = SqlSchema.findAll({
    Request: S.Struct({ org: OrganizationId, keys: piece(S.String) }),
    Result: StoredItemFromRow,
    execute: ({ org, keys }) =>
      sql`SELECT ${itemColumns(sql)} FROM item WHERE organizationId = ${org}
          AND skuKey IN (SELECT value FROM json_each(${keys}))`
  })
  const findBatches = SqlSchema.findAll({
    Request: Scope,
    Result: BatchRow,
    execute: ({ org, id }) =>
      sql`SELECT id, confirmedByName, confirmedAt, created, updated, already, notImported, takenBackByName, takenBackAt,
            takeBackId, removed, restored, kept
          FROM importBatch WHERE organizationId = ${org} AND importId = ${id} ORDER BY confirmedAt, rowid`
  })
  const findUploadRow = SqlSchema.findOneOption({
    Request: S.Struct({ org: OrganizationId, actor: MemberId, id: S.String }),
    Result: Upload,
    execute: ({ org, actor, id }) =>
      sql`SELECT id, fileName, headJson, rowCount, chunkCount FROM importUpload
          WHERE organizationId = ${org} AND id = ${id} AND actorId = ${actor}`
  })
  const findUploadChunks = SqlSchema.findAll({
    Request: Scope,
    Result: S.Struct({ seq: S.Int, rows: RowsJson }),
    execute: ({ org, id }) =>
      sql`SELECT seq, rowsJson AS rows FROM importUploadChunk WHERE organizationId = ${org} AND uploadId = ${id}
          ORDER BY seq`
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

/** What `readsOf` gives. */
export type ImportReads = ReturnType<typeof readsOf>

/**
 * The import store's reads, each one statement through a Schema: a part of `ImportStore.adapter.ts`, which builds it
 * once and hands its statements to the parts that ask.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SqlSchema from "effect/sql/SqlSchema"

import { and, desc, eq, exists, isNotNull, ne, sql } from "drizzle-orm"

import { Draft } from "@inventory/catalog-domain/Import/values/Draft.value"
import { OpenDraft } from "@inventory/catalog-domain/Import/values/OpenDraft.value"
import { SavedDecisionRow } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
import { Upload } from "@inventory/catalog-domain/Import/values/Upload.value"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"

import { importBatchRow } from "../ImportBatchRow.table.ts"
import { importChunk } from "../ImportChunk.table.ts"
import { importDecision } from "../ImportDecision.table.ts"
import { importDraft } from "../ImportDraft.table.ts"
import { importUpload } from "../ImportUpload.table.ts"
import { importUploadChunk } from "../ImportUploadChunk.table.ts"
import { itemRow } from "../ItemRow.table.ts"
import type { ImportStoreKit } from "./importKit.ts"
import { StoredItemFromItemRow, itemRowSelection, recorded, rowsUnderKeys } from "./itemRowReads.ts"
import type { Selects } from "./modelAlone.ts"
import { lastConfirmFirst } from "./modelAlone.ts"
import { changesOfModel } from "./modelChanges.ts"
import { piece } from "./pieces.ts"
import { decodeStoredRows } from "./storage.ts"

/**
 * Every read the import store's parts and members share.
 *
 * @category constructors
 */
export const readsOf = (kit: ImportStoreKit) => {
  const { query, Scope, ChangeRow, DecisionJson, RowsJson } = kit

  // -- Reads ---------------------------------------------------------------------------------------------------

  // The JSON columns read under the names `Draft` gives their decoded values; `choicesJson` stays text, the guards' own.
  // Who confirmed and when are one press's, so they are read as one stamp (`DraftStampJson`), the last press's. None for
  // an import never confirmed, while that press is still being written, and while the draft reads imported by a press
  // the confirms do not hold yet, whose last one is then taken back.
  const draftColumns = (db: Selects) => ({
    id: importDraft.id,
    fileName: importDraft.fileName,
    head: importDraft.headJson,
    rowCount: importDraft.rowCount,
    status: importDraft.draftStanding,
    actorName: importDraft.actorName,
    createdAt: importDraft.createdAt,
    confirmed: sql<string | null>`${db
      .select({
        stamp: sql`CASE WHEN ${importBatchRow.notImported} IS NOT NULL
          AND (${importDraft.draftStanding} <> 'Imported' OR ${importBatchRow.takeBackId} IS NULL)
          THEN json_object('by', ${importBatchRow.confirmedByName}, 'at', ${importBatchRow.confirmedAt}) END`
      })
      .from(importBatchRow)
      .where(
        and(eq(importBatchRow.organizationId, importDraft.organizationId), eq(importBatchRow.importId, importDraft.id))
      )
      .orderBy(...lastConfirmFirst(importBatchRow))
      .limit(1)}`,
    change: importDraft.draftChange,
    needsAtStart: importDraft.needsAtStart,
    modelStaged: sql<number>`(${importDraft.draftUploadJson} IS NOT NULL)`,
    choicesJson: importDraft.choicesJson,
    moves: importDraft.movesJson,
    takenBack: importDraft.takenBackJson
  })
  // Whether an item the import created is stored: one look in the index on the organization and the import.
  const itemsOf = (db: Selects) =>
    sql<number>`${exists(
      db
        .select({ one: sql`1` })
        .from(itemRow)
        .where(and(eq(itemRow.organizationId, importDraft.organizationId), eq(itemRow.importId, importDraft.id)))
    )}`
  // An import the person removed is no import here, though its row may still wait for the writes that end it.
  const draftOf = ({ org, id }: { readonly org: string; readonly id: string }) =>
    and(eq(importDraft.organizationId, org), eq(importDraft.id, id), ne(importDraft.draftStanding, "Removed"))
  const findDraft = SqlSchema.findOneOption({
    Request: Scope,
    Result: Draft,
    execute: (r) => query((db) => db.select(draftColumns(db)).from(importDraft).where(draftOf(r)))
  })
  const findOpen = SqlSchema.findAll({
    Request: S.Struct({ org: OrganizationId, limit: S.Int }),
    Result: S.Struct({ ...Draft.fields, itemsStored: S.BooleanFromBit }).pipe(
      S.decodeTo(S.toType(OpenDraft), {
        decode: SchemaGetter.transform(({ itemsStored, ...draft }) =>
          OpenDraft.make({ draft: Draft.make(draft), itemsStored })
        ),
        encode: SchemaGetter.forbidden(() => "An open import is written by its projection, never back into a read row")
      })
    ),
    execute: ({ org, limit }) =>
      query((db) =>
        db
          .select({ ...draftColumns(db), itemsStored: itemsOf(db) })
          .from(importDraft)
          .where(
            and(
              eq(importDraft.organizationId, org),
              eq(importDraft.draftStanding, "Open"),
              isNotNull(importDraft.draftUploadJson)
            )
          )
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
          .where(
            and(
              eq(importDraft.organizationId, org),
              eq(importDraft.draftStanding, "Open"),
              isNotNull(importDraft.draftUploadJson)
            )
          )
      )
  })
  const findDecisions = SqlSchema.findAll({
    Request: Scope,
    Result: S.Struct({
      ...SavedDecisionRow.fields,
      decision: DecisionJson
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
            authorId: importDecision.decidedById
          })
          .from(importDecision)
          .where(and(eq(importDecision.organizationId, org), eq(importDecision.importId, id)))
      )
  })
  const selectChanges = SqlSchema.findAll({
    Request: OrganizationId,
    Result: S.Unknown,
    execute: (org) =>
      query((db) =>
        changesOfModel({ db, org })
          .orderBy(sql`"createdAt" DESC`, sql`"rowNumber"`, sql`"part"`, sql`"field"`)
          .limit(5000)
      )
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
  const findItems = SqlSchema.findAll({
    Request: OrganizationId,
    Result: StoredItemFromItemRow,
    execute: (org) =>
      query((db) =>
        db
          .select(itemRowSelection)
          .from(itemRow)
          .where(eq(itemRow.organizationId, org))
          .orderBy(recorded("sku"), itemRow.item)
      )
  })
  // An item keeps the import, the row and the part it was created from whoever changes it, and goes with a take-back
  // that removes it.
  const findCreatedRows = SqlSchema.findAll({
    Request: Scope,
    Result: S.Struct({ rowNumber: S.Int, part: S.Int }),
    execute: ({ org, id }) =>
      query((db) =>
        db
          .select({ rowNumber: itemRow.sourceRow, part: itemRow.sourcePart })
          .from(itemRow)
          .where(and(eq(itemRow.organizationId, org), eq(itemRow.importId, id)))
          .orderBy(itemRow.sourceRow, itemRow.sourcePart)
      )
  })
  const findStored = SqlSchema.findAll({
    Request: S.Struct({ org: OrganizationId, keys: piece(S.String) }),
    Result: StoredItemFromItemRow,
    execute: (asked) => query((db) => db.select(itemRowSelection).from(itemRow).where(rowsUnderKeys(asked)))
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
    findChanges,
    findChunks,
    findItems,
    findCreatedRows,
    findStored,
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

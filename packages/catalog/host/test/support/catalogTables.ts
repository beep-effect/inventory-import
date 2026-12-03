/**
 * Stored rows of the catalog, under their database column names.
 *
 * @packageDocumentation
 */

import { confirmPlan } from "@inventory/catalog-host/ConfirmPlan.table"
import { confirmPlanPiece } from "@inventory/catalog-host/ConfirmPlanPiece.table"
import { importBatch } from "@inventory/catalog-host/ImportBatch.table"
import { importBatchRow } from "@inventory/catalog-host/ImportBatchRow.table"
import { importChange } from "@inventory/catalog-host/ImportChange.table"
import { importChangeRow } from "@inventory/catalog-host/ImportChangeRow.table"
import { importChunk } from "@inventory/catalog-host/ImportChunk.table"
import { importDecision } from "@inventory/catalog-host/ImportDecision.table"
import { importDecisionHistory } from "@inventory/catalog-host/ImportDecisionHistory.table"
import { importDraft } from "@inventory/catalog-host/ImportDraft.table"
import { importDraftFact } from "@inventory/catalog-host/ImportDraftFact.table"
import { importDraftTakenBack } from "@inventory/catalog-host/ImportDraftTakenBack.table"
import { importFileRow } from "@inventory/catalog-host/ImportFileRow.table"
import { importLineRow } from "@inventory/catalog-host/ImportLineRow.table"
import { importOutcome } from "@inventory/catalog-host/ImportOutcome.table"
import { importOutcomeRow } from "@inventory/catalog-host/ImportOutcomeRow.table"
import { importReplaced } from "@inventory/catalog-host/ImportReplaced.table"
import { importSuggestion } from "@inventory/catalog-host/ImportSuggestion.table"
import { importUpload } from "@inventory/catalog-host/ImportUpload.table"
import { importUploadChunk } from "@inventory/catalog-host/ImportUploadChunk.table"
import { importWriteList } from "@inventory/catalog-host/ImportWriteList.table"
import { item } from "@inventory/catalog-host/Item.table"
import { itemRow } from "@inventory/catalog-host/ItemRow.table"
import { itemRowCopy } from "@inventory/catalog-host/ItemRowCopy.table"
import { projectionMarker } from "@inventory/catalog-host/ProjectionMarker.table"

export const catalogTables = {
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

const id = "7c13a2c8-b43c-4cea-b100-b7b6713a90b3"
const at = "2026-01-01T00:00:00.000Z"

/** One related row per table in foreign-key order. */
export const catalogFixtures = {
  importUpload: {
    id,
    organizationId: "org_prairie",
    actorId: "mem_marcus",
    actorName: "Editor",
    requestKey: "requestKey",
    fileName: "items.csv",
    headJson:
      '{"fileName":"items.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}',
    rowCount: 1,
    chunkCount: 1,
    createdAt: at
  },
  importUploadChunk: {
    organizationId: "org_prairie",
    uploadId: id,
    seq: 1,
    rowCount: 1,
    rowsJson: '[{"rowNumber":1,"cells":[]}]'
  },
  importDraft: {
    id,
    organizationId: "org_prairie",
    actorId: "mem_marcus",
    actorName: "Editor",
    fileName: "items.csv",
    headJson:
      '{"fileName":"items.csv","kind":"Csv","sheet":null,"headerRowNumber":1,"columns":[{"index":0,"letter":"A","label":"SKU"}],"notes":[]}',
    rowCount: 1,
    status: "Open",
    importedBy: null,
    importedAt: null,
    revision: 0,
    needsAtStart: 0,
    choicesJson: "[]",
    createdAt: at,
    movesJson: "[]",
    takenBackJson: "[]",
    takenBackFrom: 0,
    saves: 0,
    draftUploadJson: null,
    draftChange: 0,
    draftStanding: "Open"
  },
  importChunk: {
    organizationId: "org_prairie",
    importId: id,
    seq: 1,
    rowsJson: '[{"rowNumber":1,"cells":[]}]'
  },
  importDecision: {
    organizationId: "org_prairie",
    importId: id,
    rowId: "row-1",
    decisionJson: "{}",
    decidedById: "mem_marcus",
    decidedByName: "decidedByName",
    updatedAt: at,
    savedRevision: 0,
    lastSavedById: null,
    lastSavedRevision: 0,
    draftHolds: null
  },
  importSuggestion: {
    id,
    organizationId: "org_prairie",
    importId: id,
    kind: "Name",
    rowId: "row-1",
    rowNumber: 1,
    field: "name",
    fromValue: "fromValue",
    toValue: "toValue",
    columnIndex: null,
    madeBy: "Rule",
    model: null,
    confidence: "Medium",
    basis: "basis",
    basisFormat: null,
    askedById: "mem_marcus",
    createdAt: at
  },
  importBatch: {
    locale: null,
    catalogHash: null,
    id,
    organizationId: "org_prairie",
    importId: id,
    confirmedById: "mem_marcus",
    confirmedByName: "Editor",
    confirmedAt: at,
    created: 0,
    updated: 0,
    already: 0,
    notImported: 0,
    takeBackId: null,
    takenBackById: null,
    takenBackByName: null,
    takenBackAt: null,
    removed: 0,
    restored: 0,
    kept: 0
  },
  importOutcome: {
    reasonFormat: null,
    organizationId: "org_prairie",
    importId: id,
    rowNumber: 1,
    part: 0,
    sku: "ABC-0123",
    name: "Washer",
    outcome: "Created",
    reason: "",
    decidedBy: null,
    decidedByName: null
  },
  importChange: {
    organizationId: "org_prairie",
    importId: id,
    batchId: id,
    rowNumber: 1,
    part: 0,
    sku: "ABC-0123",
    field: "name",
    fromValue: "fromValue",
    toValue: "toValue",
    source: "Person",
    decidedBy: "Person",
    decidedByName: null,
    how: "Typed",
    basisFormat: null,
    basis: null,
    confidence: null,
    createdAt: at
  },
  importWriteList: {
    organizationId: "org_prairie",
    importId: id,
    writeId: "writeId",
    list: "Keys",
    seq: 1,
    piece: '["ABC-0123"]'
  },
  item: {
    id,
    organizationId: "org_prairie",
    sku: "ABC-0123",
    skuKey: "ABC-0123",
    name: "Washer",
    description: null,
    category: "Components",
    uom: "EA",
    unitCost: "1.25",
    quantityOnHand: 0,
    reorderPoint: null,
    isActive: 1,
    lotTracked: 0,
    tags: "[]",
    firstReceivedOn: null,
    discontinuedOn: null,
    dimensions: null,
    vendors: "[]",
    importId: id,
    batchId: id,
    sourceRow: 1,
    sourcePart: 0,
    createdById: "mem_marcus",
    createdBy: "Editor",
    createdAt: at,
    revision: 1,
    updatedById: null,
    updatedBy: null,
    updatedAt: null
  },
  importReplaced: {
    organizationId: "org_prairie",
    importId: id,
    batchId: id,
    itemId: id,
    sourceRow: 1,
    sourcePart: 0,
    name: "Washer",
    description: null,
    category: "Components",
    uom: "EA",
    unitCost: "1.25",
    quantityOnHand: 1,
    reorderPoint: null,
    isActive: 1,
    lotTracked: 1,
    tags: "[]",
    firstReceivedOn: null,
    discontinuedOn: null,
    dimensions: null,
    vendors: "[]",
    revision: 1,
    updatedById: null,
    updatedBy: null,
    updatedAt: null,
    revisionAfter: 1,
    restored: 0
  },
  projectionMarker: {
    organizationId: "org_prairie",
    projection: "DraftRows",
    stream: "draft",
    seq: 1,
    importId: id
  },
  importDraftFact: {
    organizationId: "org_prairie",
    importId: id,
    kind: "Fact",
    stream: "draft",
    seq: 1,
    position: 1,
    payload: '{"_tag":"Stood","change":1,"standing":"Open"}'
  },
  importDecisionHistory: {
    organizationId: "org_prairie",
    importId: id,
    position: 1,
    memberId: "mem_marcus",
    changeNumber: 1,
    latestChange: 1,
    payload:
      '{"by":"mem_marcus","entry":{"_tag":"Group","step":"group","label":"Test","change":1,"group":1,"inForce":true,"undone":false,"undoneAt":0,"redo":false},"under":null}'
  },
  importDraftTakenBack: {
    organizationId: "org_prairie",
    importId: id,
    payload: '{"rowId":"row-1","field":"name","kind":"Accept","matching":1,"group":null}'
  },
  itemRow: {
    organizationId: "org_prairie",
    item: "org_prairie/ABC-0123",
    createdBy: "Editor",
    importId: id,
    confirm: id,
    sourceRow: 1,
    sourcePart: 1,
    fields: "{}",
    version: "v1"
  },
  itemRowCopy: {
    organizationId: "org_prairie",
    item: "org_prairie/ABC-0123",
    stream: "draft",
    seq: 1,
    importId: id,
    confirm: id,
    replacedById: "replacedById",
    fields: "{}",
    version: "v1",
    replacedBy: "replacedBy",
    restored: 0
  },
  confirmPlan: {
    organizationId: "org_prairie",
    commandId: id,
    importId: id,
    stagedAt: 1,
    seen: 1,
    shown: "shown",
    planAt: 1,
    digest: "digest",
    generation: "0123456789abcdef0123456789abcdef",
    kept: 0
  },
  confirmPlanPiece: {
    organizationId: "org_prairie",
    commandId: id,
    kind: "Replacements",
    position: 1,
    payload: '[{"row":"row-1","itemId":"7c13a2c8-b43c-4cea-b100-b7b6713a90b3","revision":1}]'
  },
  importFileRow: {
    organizationId: "org_prairie",
    importId: id,
    fileName: "items.csv"
  },
  importBatchRow: {
    organizationId: "org_prairie",
    id,
    importId: id,
    confirmedById: "mem_marcus",
    confirmedByName: "Editor",
    confirmedAt: at,
    created: null,
    updated: null,
    already: null,
    notImported: null,
    takeBackId: null,
    takeBackChange: null,
    takenBackById: null,
    takenBackByName: null,
    takenBackAt: null,
    removed: null,
    restored: null,
    kept: null
  },
  importOutcomeRow: {
    reasonFormat: null,
    organizationId: "org_prairie",
    importId: id,
    rowNumber: 1,
    part: 1,
    sku: "ABC-0123",
    name: "Washer",
    outcome: "Created",
    reason: "",
    decidedBy: '{"kind":"Nobody"}'
  },
  importChangeRow: {
    organizationId: "org_prairie",
    importId: id,
    batch: "batch",
    rowNumber: 1,
    part: 1,
    sku: "ABC-0123",
    field: "name",
    how: "Typed",
    change: '{"how":"Typed","from":"old","to":"new","field":"name"}',
    decidedByName: null,
    at: at
  },
  importLineRow: {
    organizationId: "org_prairie",
    id,
    actorId: "mem_marcus",
    actorName: "Editor",
    fact: null,
    action: "ImportedItems",
    detail: "detail",
    createdAt: at
  }
} satisfies { readonly [K in keyof typeof catalogTables]: (typeof catalogTables)[K]["$inferSelect"] }

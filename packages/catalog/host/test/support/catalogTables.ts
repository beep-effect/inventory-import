/**
 * Stored rows of the catalog, under their database column names.
 *
 * @packageDocumentation
 */

import { catalogTables } from "../../src/internal/catalogTables.ts"
export { catalogTables }

const id = "7c13a2c8-b43c-4cea-b100-b7b6713a90b3"
const at = "2026-01-01T00:00:00.000Z"

/** One related row per table in foreign-key order. */
export const catalogFixtures = {
  changeLogEntry: {
    position: 1,
    organizationId: "org_prairie",
    previousPosition: 0,
    kind: "Delete",
    fields: null,
    sku: "BLT-0042"
  },
  changeLogHead: {
    organizationId: "org_prairie",
    source: "0123456789abcdef0123456789abcdef",
    position: 1,
    acknowledged: 0
  },
  teamChannel: { organizationId: "org_prairie", channelId: "123456789012345678", setBy: "mem_marcus", setAt: at },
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
    needsAtStart: 0,
    choicesJson: "[]",
    createdAt: at,
    movesJson: "[]",
    takenBackJson: "[]",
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
    score: null,
    basis: "basis",
    basisFormat: null,
    askedById: "mem_marcus",
    createdAt: at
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
    version: "v1",
    aisle: "",
    createdAt: at,
    revision: 1,
    changedById: "mem_marcus",
    changedBy: "Marcus Hale",
    changedAt: at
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
    restored: 0,
    changedById: "mem_marcus",
    changedBy: "Marcus Hale",
    changedAt: at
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
    confirmedOperator: null,
    confirmedAt: at,
    created: null,
    updated: null,
    already: null,
    notImported: null,
    takeBackId: null,
    takeBackChange: null,
    takenBackById: null,
    takenBackByName: null,
    takenBackOperator: null,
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
    operator: null,
    fact: null,
    action: "ImportedItems",
    detail: "detail",
    createdAt: at,
    pressId: "00000000-0000-4000-8000-000000000001"
  },
  uploadAttempt: {
    organizationId: "org_prairie",
    memberId: "mem_marcus",
    key: "3f2b8c1e-5d47-4a90-9b6e-0c8a7d21f4b3",
    uploadId: id,
    digest: "v1:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  }
} satisfies { readonly [K in keyof typeof catalogTables]: (typeof catalogTables)[K]["$inferSelect"] }

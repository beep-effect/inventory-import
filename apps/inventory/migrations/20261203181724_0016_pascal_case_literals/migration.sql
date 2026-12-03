-- Rename the stored vocabulary. Child tables are copied against the new parents before the old
-- child tables are dropped, so foreign keys remain valid and the old item's cascade deletes no copies.
-- Keep the original rowids, indexes and search triggers. The search index uses the same item rowids.
PRAGMA defer_foreign_keys = true;

CREATE TABLE pclLiteralWords (
  family TEXT NOT NULL,
  old TEXT NOT NULL,
  new TEXT NOT NULL,
  PRIMARY KEY (family, old)
);

INSERT INTO pclLiteralWords (family, old, new) VALUES
  ('Activity', 'Added a person', 'AddedPerson'),
  ('Activity', 'Changed a role', 'ChangedRole'),
  ('Activity', 'Removed a person', 'RemovedPerson'),
  ('Activity', 'Imported items', 'ImportedItems'),
  ('Activity', 'Took back an import', 'TookBackAnImport'),
  ('Activity', 'Reopened an import', 'ReopenedAnImport'),
  ('Activity', 'Removed an import', 'RemovedAnImport'),
  ('Activity', 'Matched a column', 'MatchedAColumn'),
  ('Activity', 'Uploaded a file', 'UploadedAFile'),
  ('Activity', 'Asked for a view', 'AskedForAView'),
  ('Activity', 'Asked for suggestions', 'AskedForSuggestions'),
  ('Activity', 'Edited an item', 'EditedAnItem'),
  ('Activity', 'Import failed, nothing was written', 'ImportFailed'),
  ('Activity', 'Take-back failed, nothing was changed', 'TakeBackFailed'),
  ('Category', 'raw-materials', 'RawMaterials'),
  ('Category', 'components', 'Components'),
  ('Category', 'finished-goods', 'FinishedGoods'),
  ('Category', 'packaging', 'Packaging'),
  ('Category', 'supplies', 'Supplies'),
  ('ChangeHow', 'appliedByRule', 'AppliedByRule'),
  ('ChangeHow', 'acceptedProposal', 'AcceptedProposal'),
  ('ChangeHow', 'typed', 'Typed'),
  ('ChangeSentence', 'applied by a rule', 'AppliedByRule'),
  ('ChangeSentence', 'accepted a proposal', 'AcceptedProposal'),
  ('ChangeSentence', 'typed or chose a value', 'Typed'),
  ('ColumnKind', 'column', 'Column'),
  ('ColumnKind', 'noneOnPurpose', 'NoneOnPurpose'),
  ('ColumnKind', 'notMatched', 'NotMatched'),
  ('Confidence', 'high', 'High'),
  ('Confidence', 'medium', 'Medium'),
  ('Confidence', 'low', 'Low'),
  ('Decider', 'rule', 'Rule'),
  ('Decider', 'person', 'Person'),
  ('Decider', 'nobody', 'Nobody'),
  ('DraftStanding', 'open', 'Open'),
  ('DraftStanding', 'imported', 'Imported'),
  ('DraftStanding', 'takenBack', 'TakenBack'),
  ('DraftStanding', 'removed', 'Removed'),
  ('DraftUploadKind', 'upload', 'Upload'),
  ('FileKind', 'csv', 'Csv'),
  ('FileKind', 'xlsx', 'Xlsx'),
  ('JournalKind', 'fact', 'Fact'),
  ('JournalKind', 'act', 'Act'),
  ('ListName', 'sets', 'Sets'),
  ('ListName', 'clears', 'Clears'),
  ('ListName', 'keys', 'Keys'),
  ('ListName', 'items', 'Items'),
  ('ListName', 'created', 'Created'),
  ('ListName', 'suggestions', 'Suggestions'),
  ('ModelCall', 'view', 'View'),
  ('ModelCall', 'check', 'Check'),
  ('ModelCall', 'suggest', 'Suggest'),
  ('NoteKind', 'rowsAboveHeader', 'RowsAboveHeader'),
  ('NoteKind', 'blankRows', 'BlankRows'),
  ('NoteKind', 'secondTable', 'SecondTable'),
  ('NoteKind', 'totalRow', 'TotalRow'),
  ('NoteKind', 'duplicateHeader', 'DuplicateHeader'),
  ('NoteKind', 'emptyHeader', 'EmptyHeader'),
  ('NoteKind', 'headerSpaces', 'HeaderSpaces'),
  ('NoteKind', 'cellSpaces', 'CellSpaces'),
  ('NoteKind', 'shortRows', 'ShortRows'),
  ('NoteKind', 'extraCells', 'ExtraCells'),
  ('NoteKind', 'formulas', 'Formulas'),
  ('NoteKind', 'formulaWithoutResult', 'FormulaWithoutResult'),
  ('NoteKind', 'errorCells', 'ErrorCells'),
  ('NoteKind', 'unreadableCells', 'UnreadableCells'),
  ('NoteKind', 'formatNotShown', 'FormatNotShown'),
  ('NoteKind', 'dates', 'Dates'),
  ('NoteKind', 'leadingZeros', 'LeadingZeros'),
  ('NoteKind', 'longNumbers', 'LongNumbers'),
  ('NoteKind', 'mergedCells', 'MergedCells'),
  ('NoteKind', 'hiddenRows', 'HiddenRows'),
  ('NoteKind', 'hiddenColumns', 'HiddenColumns'),
  ('NoteKind', 'hiddenSheets', 'HiddenSheets'),
  ('NoteKind', 'delimiter', 'Delimiter'),
  ('NoteKind', 'notUtf8', 'NotUtf8'),
  ('NoteKind', 'strayQuote', 'StrayQuote'),
  ('NoteKind', 'wrongExtension', 'WrongExtension'),
  ('NoteKind', 'notesNotKept', 'NotesNotKept'),
  ('NoteLevel', 'info', 'Info'),
  ('NoteLevel', 'warning', 'Warning'),
  ('Outcome', 'created', 'Created'),
  ('Outcome', 'updated', 'Updated'),
  ('Outcome', 'already', 'Already'),
  ('Outcome', 'notImported', 'NotImported'),
  ('Outcome', 'takenBack', 'TakenBack'),
  ('PatchKind', 'accept', 'Accept'),
  ('PatchKind', 'edit', 'Edit'),
  ('PatchKind', 'leaveOut', 'LeaveOut'),
  ('PatchKind', 'keep', 'Keep'),
  ('PatchKind', 'putBack', 'PutBack'),
  ('PatchKind', 'revert', 'Revert'),
  ('PatchKind', 'stored', 'Stored'),
  ('PieceKind', 'rows', 'Rows'),
  ('PieceKind', 'replacements', 'Replacements'),
  ('PlannedStatus', 'ready', 'Ready'),
  ('PlannedStatus', 'update', 'Update'),
  ('PlannedStatus', 'already', 'Already'),
  ('PlannedStatus', 'notImported', 'NotImported'),
  ('Source', 'rule', 'Rule'),
  ('Source', 'model', 'Model'),
  ('Source', 'person', 'Person'),
  ('Stocking', 'active', 'Active'),
  ('Stocking', 'inactive', 'Inactive'),
  ('Stocking', 'discontinued', 'Discontinued'),
  ('StoredChoice', 'keep', 'Keep'),
  ('StoredChoice', 'replace', 'Replace'),
  ('SuggestionKind', 'name', 'Name'),
  ('SuggestionKind', 'category', 'Category'),
  ('SuggestionKind', 'column', 'Column'),
  ('TakenBackKind', 'accept', 'Accept'),
  ('TakenBackKind', 'stored', 'Stored'),
  ('TakenBackKind', 'twin', 'Twin'),
  ('TakenBackKind', 'undo', 'Undo');

CREATE TABLE importDraft_pcl (
  id TEXT NOT NULL,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  actorId TEXT NOT NULL,
  actorName TEXT NOT NULL,
  fileName TEXT NOT NULL,
  headJson TEXT NOT NULL,
  rowCount INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Open', 'Imported', 'TakenBack')),
  importedBy TEXT,
  importedAt TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  needsAtStart INTEGER NOT NULL DEFAULT 0,
  choicesJson TEXT NOT NULL DEFAULT '[]',
  createdAt TEXT NOT NULL,
  movesJson TEXT NOT NULL DEFAULT '[]',
  takenBackJson TEXT NOT NULL DEFAULT '[]',
  takenBackFrom INTEGER NOT NULL DEFAULT 0,
  saves INTEGER NOT NULL DEFAULT 0,
  draftUploadJson TEXT,
  draftChange INTEGER NOT NULL DEFAULT 0,
  draftStanding TEXT NOT NULL DEFAULT 'Open'
  CHECK (draftStanding IN ('Open', 'Imported', 'TakenBack', 'Removed')),
  PRIMARY KEY (organizationId, id),
  FOREIGN KEY (organizationId, actorId) REFERENCES member (organizationId, id)
);

CREATE TABLE importChunk_pcl (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  seq INTEGER NOT NULL,
  rowsJson TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId, seq),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id)
);

CREATE TABLE importDecision_pcl (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  rowId TEXT NOT NULL,
  decisionJson TEXT NOT NULL,
  decidedById TEXT NOT NULL,
  decidedByName TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  savedRevision INTEGER NOT NULL DEFAULT 0,
  lastSavedById TEXT,
  lastSavedRevision INTEGER NOT NULL DEFAULT 0,
  draftHolds INTEGER,
  PRIMARY KEY (organizationId, importId, rowId),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id),
  FOREIGN KEY (organizationId, decidedById) REFERENCES member (organizationId, id)
);

CREATE TABLE importSuggestion_pcl (
  id TEXT NOT NULL,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('Name', 'Category', 'Column')),
  rowId TEXT NOT NULL,
  rowNumber INTEGER,
  field TEXT NOT NULL,
  fromValue TEXT NOT NULL,
  toValue TEXT NOT NULL,
  columnIndex INTEGER,
  madeBy TEXT NOT NULL CHECK (madeBy IN ('Model', 'Rule')),
  model TEXT,
  confidence TEXT NOT NULL CHECK (confidence IN ('Medium', 'Low')),
  basis TEXT NOT NULL,
  askedById TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  PRIMARY KEY (organizationId, id),
  UNIQUE (organizationId, importId, rowId, field),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id),
  FOREIGN KEY (organizationId, askedById) REFERENCES member (organizationId, id)
);

CREATE TABLE importBatch_pcl (
  id TEXT NOT NULL,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  confirmedById TEXT NOT NULL,
  confirmedByName TEXT NOT NULL,
  confirmedAt TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT 0,
  updated INTEGER NOT NULL DEFAULT 0,
  already INTEGER NOT NULL DEFAULT 0,
  notImported INTEGER NOT NULL DEFAULT 0,
  takeBackId TEXT,
  takenBackById TEXT,
  takenBackByName TEXT,
  takenBackAt TEXT,
  removed INTEGER NOT NULL DEFAULT 0,
  restored INTEGER NOT NULL DEFAULT 0,
  kept INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (organizationId, id),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id),
  FOREIGN KEY (organizationId, confirmedById) REFERENCES member (organizationId, id),
  FOREIGN KEY (organizationId, takenBackById) REFERENCES member (organizationId, id),
  CHECK ((takeBackId IS NULL) = (takenBackAt IS NULL))
);

CREATE TABLE importOutcome_pcl (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  rowNumber INTEGER NOT NULL,
  part INTEGER NOT NULL DEFAULT 0,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('Created', 'Updated', 'Already', 'NotImported', 'TakenBack')),
  reason TEXT NOT NULL,
  decidedBy TEXT CHECK (decidedBy IN ('Person', 'Nobody')),
  decidedByName TEXT,
  PRIMARY KEY (organizationId, importId, rowNumber, part),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id)
);

CREATE TABLE importChange_pcl (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  batchId TEXT NOT NULL,
  rowNumber INTEGER NOT NULL,
  part INTEGER NOT NULL DEFAULT 0,
  sku TEXT NOT NULL,
  field TEXT NOT NULL,
  fromValue TEXT NOT NULL,
  toValue TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('Rule', 'Model', 'Person')),
  decidedBy TEXT NOT NULL CHECK (decidedBy IN ('Person', 'Rule')),
  decidedByName TEXT,
  how TEXT NOT NULL,
  basis TEXT,
  confidence TEXT CHECK (confidence IN ('High', 'Medium', 'Low')),
  createdAt TEXT NOT NULL,
  PRIMARY KEY (organizationId, batchId, rowNumber, part, field),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id),
  FOREIGN KEY (organizationId, batchId) REFERENCES importBatch_pcl (organizationId, id)
);

CREATE TABLE importWriteList_pcl (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  writeId TEXT NOT NULL,
  list TEXT NOT NULL CHECK (list IN ('Sets', 'Clears', 'Keys', 'Items', 'Created', 'Suggestions')),
  seq INTEGER NOT NULL,
  piece TEXT NOT NULL,
  PRIMARY KEY (organizationId, writeId, list, seq),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id)
);

CREATE TABLE importDraftFact_pcl (
  organizationId TEXT NOT NULL,
  importId TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('Fact', 'Act')),
  stream TEXT NOT NULL,
  seq INTEGER NOT NULL,
  position INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId, kind, stream, seq, position),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id)
);

CREATE TABLE importDecisionHistory_pcl (
  organizationId TEXT NOT NULL,
  importId TEXT NOT NULL,
  position INTEGER NOT NULL,
  memberId TEXT NOT NULL,
  changeNumber INTEGER NOT NULL,
  latestChange INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId, position),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id),
  FOREIGN KEY (organizationId, memberId) REFERENCES member (organizationId, id)
);

CREATE TABLE importDraftTakenBack_pcl (
  organizationId TEXT NOT NULL,
  importId TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId, payload),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id)
);

CREATE TABLE item_pcl (
  id TEXT NOT NULL,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  sku TEXT NOT NULL CHECK (sku GLOB '[A-Z][A-Z][A-Z]-[0-9][0-9][0-9][0-9]'),
  skuKey TEXT NOT NULL CHECK (skuKey = sku),
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL CHECK (category IN ('RawMaterials', 'Components', 'FinishedGoods', 'Packaging', 'Supplies')),
  uom TEXT NOT NULL CHECK (uom IN ('EA', 'BX', 'KG', 'M', 'L')),
  unitCost TEXT NOT NULL CHECK (typeof(unitCost) = 'text' AND unitCost NOT GLOB '*[^0-9.]*' AND (
    (instr(unitCost, '.') = 0 AND length(unitCost) BETWEEN 1 AND 12)
    OR (instr(unitCost, '.') BETWEEN 2 AND 13 AND instr(substr(unitCost, instr(unitCost, '.') + 1), '.') = 0
      AND length(unitCost) - instr(unitCost, '.') BETWEEN 1 AND 4))),
  quantityOnHand INTEGER NOT NULL DEFAULT 0 CHECK (quantityOnHand >= 0),
  reorderPoint INTEGER CHECK (reorderPoint IS NULL OR reorderPoint >= 0),
  isActive INTEGER NOT NULL DEFAULT 1 CHECK (isActive IN (0, 1)),
  lotTracked INTEGER NOT NULL DEFAULT 0 CHECK (lotTracked IN (0, 1)),
  tags TEXT NOT NULL DEFAULT '[]',
  firstReceivedOn TEXT,
  discontinuedOn TEXT,
  dimensions TEXT,
  vendors TEXT NOT NULL DEFAULT '[]',
  importId TEXT NOT NULL,
  batchId TEXT NOT NULL,
  sourceRow INTEGER NOT NULL,
  sourcePart INTEGER NOT NULL DEFAULT 0,
  createdById TEXT NOT NULL,
  createdBy TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  updatedById TEXT,
  updatedBy TEXT,
  updatedAt TEXT,
  PRIMARY KEY (organizationId, id),
  UNIQUE (organizationId, skuKey),
  CHECK (discontinuedOn IS NULL OR isActive = 0),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id),
  FOREIGN KEY (organizationId, batchId) REFERENCES importBatch_pcl (organizationId, id),
  FOREIGN KEY (organizationId, createdById) REFERENCES member (organizationId, id),
  FOREIGN KEY (organizationId, updatedById) REFERENCES member (organizationId, id)
);

CREATE TABLE importReplaced_pcl (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  batchId TEXT NOT NULL,
  itemId TEXT NOT NULL,
  sourceRow INTEGER NOT NULL,
  sourcePart INTEGER NOT NULL DEFAULT 0,
  name TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL,
  uom TEXT NOT NULL,
  unitCost TEXT NOT NULL CHECK (typeof(unitCost) = 'text' AND unitCost NOT GLOB '*[^0-9.]*' AND (
    (instr(unitCost, '.') = 0 AND length(unitCost) BETWEEN 1 AND 12)
    OR (instr(unitCost, '.') BETWEEN 2 AND 13 AND instr(substr(unitCost, instr(unitCost, '.') + 1), '.') = 0
      AND length(unitCost) - instr(unitCost, '.') BETWEEN 1 AND 4))),
  quantityOnHand INTEGER NOT NULL,
  reorderPoint INTEGER,
  isActive INTEGER NOT NULL,
  lotTracked INTEGER NOT NULL,
  tags TEXT NOT NULL,
  firstReceivedOn TEXT,
  discontinuedOn TEXT,
  dimensions TEXT,
  vendors TEXT NOT NULL,
  revision INTEGER NOT NULL,
  updatedById TEXT,
  updatedBy TEXT,
  updatedAt TEXT,
  revisionAfter INTEGER NOT NULL,
  restored INTEGER NOT NULL DEFAULT 0 CHECK (restored IN (0, 1)),
  PRIMARY KEY (organizationId, batchId, itemId),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft_pcl (organizationId, id),
  FOREIGN KEY (organizationId, batchId) REFERENCES importBatch_pcl (organizationId, id),
  FOREIGN KEY (organizationId, updatedById) REFERENCES member (organizationId, id),
  FOREIGN KEY (organizationId, itemId) REFERENCES item_pcl (organizationId, id) ON DELETE CASCADE
);

CREATE TABLE confirmPlanPiece_pcl (
  organizationId TEXT NOT NULL,
  commandId TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('Rows', 'Replacements')),
  position INTEGER NOT NULL CHECK (position >= 0),
  payload TEXT NOT NULL,
  PRIMARY KEY (organizationId, commandId, kind, position),
  FOREIGN KEY (organizationId, commandId) REFERENCES confirmPlan (organizationId, commandId)
    ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE modelCall_pcl (
  id TEXT NOT NULL,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  actorId TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('View', 'Check', 'Suggest')),
  createdAt TEXT NOT NULL,
  PRIMARY KEY (organizationId, id),
  FOREIGN KEY (organizationId, actorId) REFERENCES member (organizationId, id)
);

CREATE TABLE importOutcomeRow_pcl (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  rowNumber INTEGER NOT NULL CHECK (rowNumber >= 1),
  part INTEGER NOT NULL CHECK (part >= 0),
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('Created', 'Updated', 'Already', 'NotImported', 'TakenBack')),
  reason TEXT NOT NULL,
  decidedBy TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId, rowNumber, part)
);

INSERT INTO importDraft_pcl (
  rowid, id, organizationId, actorId, actorName, fileName, headJson, rowCount, status, importedBy, importedAt,
  revision, needsAtStart, choicesJson, createdAt, movesJson, takenBackJson, takenBackFrom, saves,
  draftUploadJson, draftChange, draftStanding
)
SELECT
  source.rowid, source.id, source.organizationId, source.actorId, source.actorName, source.fileName,
  source.headJson, source.rowCount, COALESCE((SELECT new FROM pclLiteralWords WHERE family = 'DraftStanding' AND
  old = source.status), source.status), source.importedBy, source.importedAt, source.revision,
  source.needsAtStart, source.choicesJson, source.createdAt, source.movesJson, source.takenBackJson,
  source.takenBackFrom, source.saves, source.draftUploadJson, source.draftChange, COALESCE((SELECT new FROM
  pclLiteralWords WHERE family = 'DraftStanding' AND old = source.draftStanding), source.draftStanding)
FROM importDraft AS source;

INSERT INTO importChunk_pcl (
  rowid, organizationId, importId, seq, rowsJson
)
SELECT
  source.rowid, source.organizationId, source.importId, source.seq, source.rowsJson
FROM importChunk AS source;

INSERT INTO importDecision_pcl (
  rowid, organizationId, importId, rowId, decisionJson, decidedById, decidedByName, updatedAt, savedRevision,
  lastSavedById, lastSavedRevision, draftHolds
)
SELECT
  source.rowid, source.organizationId, source.importId, source.rowId, source.decisionJson, source.decidedById,
  source.decidedByName, source.updatedAt, source.savedRevision, source.lastSavedById, source.lastSavedRevision,
  source.draftHolds
FROM importDecision AS source;

INSERT INTO importSuggestion_pcl (
  rowid, id, organizationId, importId, kind, rowId, rowNumber, field, fromValue, toValue, columnIndex, madeBy,
  model, confidence, basis, askedById, createdAt
)
SELECT
  source.rowid, source.id, source.organizationId, source.importId, COALESCE((SELECT new FROM pclLiteralWords WHERE
  family = 'SuggestionKind' AND old = source.kind), source.kind), source.rowId, source.rowNumber, source.field,
  source.fromValue, source.toValue, source.columnIndex, COALESCE((SELECT new FROM pclLiteralWords WHERE family =
  'Source' AND old = source.madeBy), source.madeBy), source.model, COALESCE((SELECT new FROM pclLiteralWords
  WHERE family = 'Confidence' AND old = source.confidence), source.confidence), source.basis, source.askedById,
  source.createdAt
FROM importSuggestion AS source;

INSERT INTO importBatch_pcl (
  rowid, id, organizationId, importId, confirmedById, confirmedByName, confirmedAt, created, updated, already,
  notImported, takeBackId, takenBackById, takenBackByName, takenBackAt, removed, restored, kept
)
SELECT
  source.rowid, source.id, source.organizationId, source.importId, source.confirmedById, source.confirmedByName,
  source.confirmedAt, source.created, source.updated, source.already, source.notImported, source.takeBackId,
  source.takenBackById, source.takenBackByName, source.takenBackAt, source.removed, source.restored, source.kept
FROM importBatch AS source;

INSERT INTO importOutcome_pcl (
  rowid, organizationId, importId, rowNumber, part, sku, name, outcome, reason, decidedBy, decidedByName
)
SELECT
  source.rowid, source.organizationId, source.importId, source.rowNumber, source.part, source.sku, source.name,
  COALESCE((SELECT new FROM pclLiteralWords WHERE family = 'Outcome' AND old = source.outcome), source.outcome),
  source.reason, COALESCE((SELECT new FROM pclLiteralWords WHERE family = 'Decider' AND old = source.decidedBy),
  source.decidedBy), source.decidedByName
FROM importOutcome AS source;

INSERT INTO importChange_pcl (
  rowid, organizationId, importId, batchId, rowNumber, part, sku, field, fromValue, toValue, source, decidedBy,
  decidedByName, how, basis, confidence, createdAt
)
SELECT
  source.rowid, source.organizationId, source.importId, source.batchId, source.rowNumber, source.part, source.sku,
  source.field, source.fromValue, source.toValue, COALESCE((SELECT new FROM pclLiteralWords WHERE family =
  'Source' AND old = source.source), source.source), COALESCE((SELECT new FROM pclLiteralWords WHERE family =
  'Decider' AND old = source.decidedBy), source.decidedBy), source.decidedByName, COALESCE((SELECT new FROM
  pclLiteralWords WHERE family = 'ChangeSentence' AND old = source.how), source.how), source.basis,
  COALESCE((SELECT new FROM pclLiteralWords WHERE family = 'Confidence' AND old = source.confidence),
  source.confidence), source.createdAt
FROM importChange AS source;

INSERT INTO importWriteList_pcl (
  rowid, organizationId, importId, writeId, list, seq, piece
)
SELECT
  source.rowid, source.organizationId, source.importId, source.writeId, COALESCE((SELECT new FROM pclLiteralWords
  WHERE family = 'ListName' AND old = source.list), source.list), source.seq, source.piece
FROM importWriteList AS source;

INSERT INTO importDraftFact_pcl (
  rowid, organizationId, importId, kind, stream, seq, position, payload
)
SELECT
  source.rowid, source.organizationId, source.importId, COALESCE((SELECT new FROM pclLiteralWords WHERE family =
  'JournalKind' AND old = source.kind), source.kind), source.stream, source.seq, source.position, source.payload
FROM importDraftFact AS source;

INSERT INTO importDecisionHistory_pcl (
  rowid, organizationId, importId, position, memberId, changeNumber, latestChange, payload
)
SELECT
  source.rowid, source.organizationId, source.importId, source.position, source.memberId, source.changeNumber,
  source.latestChange, source.payload
FROM importDecisionHistory AS source;

INSERT INTO importDraftTakenBack_pcl (
  rowid, organizationId, importId, payload
)
SELECT
  source.rowid, source.organizationId, source.importId, source.payload
FROM importDraftTakenBack AS source;

INSERT INTO item_pcl (
  rowid, id, organizationId, sku, skuKey, name, description, category, uom, unitCost, quantityOnHand,
  reorderPoint, isActive, lotTracked, tags, firstReceivedOn, discontinuedOn, dimensions, vendors, importId,
  batchId, sourceRow, sourcePart, createdById, createdBy, createdAt, revision, updatedById, updatedBy, updatedAt
)
SELECT
  source.rowid, source.id, source.organizationId, source.sku, source.skuKey, source.name, source.description,
  COALESCE((SELECT new FROM pclLiteralWords WHERE family = 'Category' AND old = source.category),
  source.category), source.uom, source.unitCost, source.quantityOnHand, source.reorderPoint, source.isActive,
  source.lotTracked, source.tags, source.firstReceivedOn, source.discontinuedOn, source.dimensions,
  source.vendors, source.importId, source.batchId, source.sourceRow, source.sourcePart, source.createdById,
  source.createdBy, source.createdAt, source.revision, source.updatedById, source.updatedBy, source.updatedAt
FROM item AS source;

INSERT INTO importReplaced_pcl (
  rowid, organizationId, importId, batchId, itemId, sourceRow, sourcePart, name, description, category, uom,
  unitCost, quantityOnHand, reorderPoint, isActive, lotTracked, tags, firstReceivedOn, discontinuedOn,
  dimensions, vendors, revision, updatedById, updatedBy, updatedAt, revisionAfter, restored
)
SELECT
  source.rowid, source.organizationId, source.importId, source.batchId, source.itemId, source.sourceRow,
  source.sourcePart, source.name, source.description, COALESCE((SELECT new FROM pclLiteralWords WHERE family =
  'Category' AND old = source.category), source.category), source.uom, source.unitCost, source.quantityOnHand,
  source.reorderPoint, source.isActive, source.lotTracked, source.tags, source.firstReceivedOn,
  source.discontinuedOn, source.dimensions, source.vendors, source.revision, source.updatedById,
  source.updatedBy, source.updatedAt, source.revisionAfter, source.restored
FROM importReplaced AS source;

INSERT INTO confirmPlanPiece_pcl (
  rowid, organizationId, commandId, kind, position, payload
)
SELECT
  source.rowid, source.organizationId, source.commandId, COALESCE((SELECT new FROM pclLiteralWords WHERE family =
  'PieceKind' AND old = source.kind), source.kind), source.position, source.payload
FROM confirmPlanPiece AS source;

INSERT INTO modelCall_pcl (
  rowid, id, organizationId, actorId, kind, createdAt
)
SELECT
  source.rowid, source.id, source.organizationId, source.actorId, COALESCE((SELECT new FROM pclLiteralWords WHERE
  family = 'ModelCall' AND old = source.kind), source.kind), source.createdAt
FROM modelCall AS source;

INSERT INTO importOutcomeRow_pcl (
  rowid, organizationId, importId, rowNumber, part, sku, name, outcome, reason, decidedBy
)
SELECT
  source.rowid, source.organizationId, source.importId, source.rowNumber, source.part, source.sku, source.name,
  COALESCE((SELECT new FROM pclLiteralWords WHERE family = 'Outcome' AND old = source.outcome), source.outcome),
  source.reason, source.decidedBy
FROM importOutcomeRow AS source;

-- Drop the old children first. The old item triggers must never remove the retained FTS entries.
DROP TRIGGER item_search_insert;
DROP TRIGGER item_search_update;
DROP TRIGGER item_search_delete;
DROP TABLE importOutcomeRow;
DROP TABLE modelCall;
DROP TABLE confirmPlanPiece;
DROP TABLE importReplaced;
DROP TABLE item;
DROP TABLE importDraftTakenBack;
DROP TABLE importDecisionHistory;
DROP TABLE importDraftFact;
DROP TABLE importWriteList;
DROP TABLE importChange;
DROP TABLE importOutcome;
DROP TABLE importBatch;
DROP TABLE importSuggestion;
DROP TABLE importDecision;
DROP TABLE importChunk;
DROP TABLE importDraft;

ALTER TABLE importDraft_pcl RENAME TO importDraft;
ALTER TABLE importChunk_pcl RENAME TO importChunk;
ALTER TABLE importDecision_pcl RENAME TO importDecision;
ALTER TABLE importSuggestion_pcl RENAME TO importSuggestion;
ALTER TABLE importBatch_pcl RENAME TO importBatch;
ALTER TABLE importOutcome_pcl RENAME TO importOutcome;
ALTER TABLE importChange_pcl RENAME TO importChange;
ALTER TABLE importWriteList_pcl RENAME TO importWriteList;
ALTER TABLE importDraftFact_pcl RENAME TO importDraftFact;
ALTER TABLE importDecisionHistory_pcl RENAME TO importDecisionHistory;
ALTER TABLE importDraftTakenBack_pcl RENAME TO importDraftTakenBack;
ALTER TABLE item_pcl RENAME TO item;
ALTER TABLE importReplaced_pcl RENAME TO importReplaced;
ALTER TABLE confirmPlanPiece_pcl RENAME TO confirmPlanPiece;
ALTER TABLE modelCall_pcl RENAME TO modelCall;
ALTER TABLE importOutcomeRow_pcl RENAME TO importOutcomeRow;

CREATE INDEX importDraft_org ON importDraft (organizationId, status, createdAt DESC);

CREATE INDEX importBatch_import ON importBatch (organizationId, importId, confirmedAt);

CREATE INDEX importBatch_takeBack ON importBatch (organizationId, takeBackId);

CREATE INDEX importChange_org ON importChange (organizationId, createdAt DESC);

CREATE INDEX importChange_import ON importChange (organizationId, importId);

CREATE INDEX modelCall_org ON modelCall (organizationId, createdAt DESC);

CREATE INDEX item_import ON item (organizationId, importId, sourceRow, sourcePart);

CREATE INDEX item_batch ON item (organizationId, batchId, sourceRow, sourcePart);

CREATE INDEX item_org_sku ON item (organizationId, sku COLLATE NOCASE, id);

CREATE INDEX importReplaced_import ON importReplaced (organizationId, importId);

CREATE INDEX importReplaced_item ON importReplaced (organizationId, itemId);

CREATE TRIGGER item_search_insert AFTER INSERT ON item BEGIN
  INSERT INTO itemSearch (rowid, name, sku, description, organizationId, itemId)
  VALUES (new.rowid, new.name, new.sku, COALESCE(new.description, ''), new.organizationId, new.id); END;

CREATE TRIGGER item_search_update AFTER UPDATE OF name, sku, description ON item BEGIN
  UPDATE itemSearch SET name = new.name, sku = new.sku, description = COALESCE(new.description, '')
  WHERE rowid = old.rowid; END;

CREATE TRIGGER item_search_delete AFTER DELETE ON item BEGIN
  DELETE FROM itemSearch WHERE rowid = old.rowid; END;

CREATE INDEX importDecisionHistory_steps ON importDecisionHistory
  (organizationId, importId, memberId, latestChange DESC, position);

CREATE INDEX importDecisionHistory_undo ON importDecisionHistory
  (organizationId, importId, memberId, changeNumber, position);

-- Update unconstrained words in place. Typed text, names and Activity detail keep their original characters.
UPDATE activity SET action = (SELECT new FROM pclLiteralWords WHERE family = 'Activity' AND old = action)
WHERE action IN (SELECT old FROM pclLiteralWords WHERE family = 'Activity');
UPDATE importLineRow SET action = (SELECT new FROM pclLiteralWords WHERE family = 'Activity' AND old = action)
WHERE action IN (SELECT old FROM pclLiteralWords WHERE family = 'Activity');

-- A category suggestion names a listed category. Its earlier cell text is data from the file.
UPDATE importSuggestion
SET toValue = (SELECT new FROM pclLiteralWords WHERE family = 'Category' AND old = toValue)
WHERE kind = 'Category' AND toValue IN (SELECT old FROM pclLiteralWords WHERE family = 'Category');

UPDATE importChangeRow SET how = (SELECT new FROM pclLiteralWords WHERE family = 'ChangeHow' AND old = how)
WHERE how IN (SELECT old FROM pclLiteralWords WHERE family = 'ChangeHow');

UPDATE importChangeRow SET change = json_replace(
  change, '$.how', (SELECT new FROM pclLiteralWords WHERE family = 'ChangeHow' AND old = json_extract(change, '$.how'))
)
WHERE json_valid(change)
  AND json_extract(change, '$.how') IN (SELECT old FROM pclLiteralWords WHERE family = 'ChangeHow');

UPDATE importChangeRow SET change = json_replace(
  change, '$.source', (SELECT new FROM pclLiteralWords WHERE family = 'Source' AND old = json_extract(change, '$.source'))
)
WHERE json_valid(change)
  AND json_extract(change, '$.source') IN (SELECT old FROM pclLiteralWords WHERE family = 'Source');

UPDATE importChangeRow SET change = json_replace(
  change, '$.confidence', (SELECT new FROM pclLiteralWords WHERE family = 'Confidence' AND old = json_extract(change, '$.confidence'))
)
WHERE json_valid(change)
  AND json_extract(change, '$.confidence') IN (SELECT old FROM pclLiteralWords WHERE family = 'Confidence');

UPDATE importOutcomeRow SET decidedBy = json_replace(
  decidedBy, '$.kind', (SELECT new FROM pclLiteralWords WHERE family = 'Decider' AND old = json_extract(decidedBy, '$.kind'))
)
WHERE json_valid(decidedBy)
  AND json_extract(decidedBy, '$.kind') IN (SELECT old FROM pclLiteralWords WHERE family = 'Decider');

UPDATE importDraft SET headJson = json_replace(
  headJson, '$.kind', (SELECT new FROM pclLiteralWords WHERE family = 'FileKind' AND old = json_extract(headJson, '$.kind'))
)
WHERE json_valid(headJson)
  AND json_extract(headJson, '$.kind') IN (SELECT old FROM pclLiteralWords WHERE family = 'FileKind');

UPDATE importDraft
SET headJson = json_replace(headJson, '$.notes', json((SELECT json_group_array(json(
  json_replace(value,
    '$.kind', COALESCE(
      (SELECT new FROM pclLiteralWords WHERE family = 'NoteKind' AND old = json_extract(value, '$.kind')),
      json_extract(value, '$.kind')),
    '$.level', COALESCE(
      (SELECT new FROM pclLiteralWords WHERE family = 'NoteLevel' AND old = json_extract(value, '$.level')),
      json_extract(value, '$.level')))
)) FROM json_each(headJson, '$.notes'))))
WHERE json_valid(headJson) AND json_type(headJson, '$.notes') = 'array'
  AND json_array_length(headJson, '$.notes') > 0;

UPDATE importUpload SET headJson = json_replace(
  headJson, '$.kind', (SELECT new FROM pclLiteralWords WHERE family = 'FileKind' AND old = json_extract(headJson, '$.kind'))
)
WHERE json_valid(headJson)
  AND json_extract(headJson, '$.kind') IN (SELECT old FROM pclLiteralWords WHERE family = 'FileKind');

UPDATE importUpload
SET headJson = json_replace(headJson, '$.notes', json((SELECT json_group_array(json(
  json_replace(value,
    '$.kind', COALESCE(
      (SELECT new FROM pclLiteralWords WHERE family = 'NoteKind' AND old = json_extract(value, '$.kind')),
      json_extract(value, '$.kind')),
    '$.level', COALESCE(
      (SELECT new FROM pclLiteralWords WHERE family = 'NoteLevel' AND old = json_extract(value, '$.level')),
      json_extract(value, '$.level')))
)) FROM json_each(headJson, '$.notes'))))
WHERE json_valid(headJson) AND json_type(headJson, '$.notes') = 'array'
  AND json_array_length(headJson, '$.notes') > 0;

UPDATE importDraft
SET choicesJson = (SELECT json_group_array(json(
  json_replace(value, '$.by', COALESCE((SELECT new FROM pclLiteralWords WHERE family = 'Decider' AND old =
  json_extract(value, '$.by')), json_extract(value, '$.by')))
)) FROM json_each(choicesJson))
WHERE json_valid(choicesJson) AND json_type(choicesJson) = 'array' AND json_array_length(choicesJson) > 0;

UPDATE importDraft
SET takenBackJson = (SELECT json_group_array(json(
  json_replace(value, '$.kind', COALESCE((SELECT new FROM pclLiteralWords WHERE family = 'TakenBackKind' AND old =
  json_extract(value, '$.kind')), json_extract(value, '$.kind')))
)) FROM json_each(takenBackJson))
WHERE json_valid(takenBackJson) AND json_type(takenBackJson) = 'array' AND json_array_length(takenBackJson) > 0;

UPDATE importDraft SET draftUploadJson = json_replace(
  draftUploadJson, '$.kind', (SELECT new FROM pclLiteralWords WHERE family = 'DraftUploadKind' AND old = json_extract(draftUploadJson, '$.kind'))
)
WHERE json_valid(draftUploadJson)
  AND json_extract(draftUploadJson, '$.kind') IN (SELECT old FROM pclLiteralWords WHERE family = 'DraftUploadKind');

UPDATE importDraft SET draftUploadJson = json_replace(
  draftUploadJson, '$.action', (SELECT new FROM pclLiteralWords WHERE family = 'Activity' AND old = json_extract(draftUploadJson, '$.action'))
)
WHERE json_valid(draftUploadJson)
  AND json_extract(draftUploadJson, '$.action') IN (SELECT old FROM pclLiteralWords WHERE family = 'Activity');

UPDATE importDecision SET decisionJson = json_replace(
  decisionJson, '$.stored', (SELECT new FROM pclLiteralWords WHERE family = 'StoredChoice' AND old = json_extract(decisionJson, '$.stored'))
)
WHERE json_valid(decisionJson)
  AND json_extract(decisionJson, '$.stored') IN (SELECT old FROM pclLiteralWords WHERE family = 'StoredChoice');

UPDATE importDraftTakenBack SET payload = json_replace(
  payload, '$.kind', (SELECT new FROM pclLiteralWords WHERE family = 'TakenBackKind' AND old = json_extract(payload, '$.kind'))
)
WHERE json_valid(payload)
  AND json_extract(payload, '$.kind') IN (SELECT old FROM pclLiteralWords WHERE family = 'TakenBackKind');

UPDATE importDraftFact SET payload = json_replace(
  payload, '$.standing', (SELECT new FROM pclLiteralWords WHERE family = 'DraftStanding' AND old = json_extract(payload, '$.standing'))
)
WHERE kind = 'Fact' AND json_extract(payload, '$._tag') = 'Stood' AND json_valid(payload)
  AND json_extract(payload, '$.standing') IN (SELECT old FROM pclLiteralWords WHERE family = 'DraftStanding');

-- Some facts, decisions and staged list entries hold a second JSON value as a string.
UPDATE importDraftFact
SET payload = json_replace(payload, '$.flags',
  json_replace(json_extract(payload, '$.flags'), '$.stored', (SELECT new FROM pclLiteralWords WHERE family = 'StoredChoice' AND old = json_extract(json_extract(payload, '$.flags'), '$.stored'))) || '')
WHERE (kind = 'Act' OR json_extract(payload, '$._tag') = 'Own') AND json_valid(payload) AND json_valid(json_extract(payload, '$.flags'))
  AND json_extract(json_extract(payload, '$.flags'), '$.stored') IN (SELECT old FROM pclLiteralWords WHERE family = 'StoredChoice');

UPDATE importDecisionHistory
SET payload = json_replace(payload, '$.entry.flags',
  json_replace(json_extract(payload, '$.entry.flags'), '$.stored', (SELECT new FROM pclLiteralWords WHERE family = 'StoredChoice' AND old = json_extract(json_extract(payload, '$.entry.flags'), '$.stored'))) || '')
WHERE json_extract(payload, '$.entry._tag') = 'Row' AND json_valid(payload) AND json_valid(json_extract(payload, '$.entry.flags'))
  AND json_extract(json_extract(payload, '$.entry.flags'), '$.stored') IN (SELECT old FROM pclLiteralWords WHERE family = 'StoredChoice');

-- Keep each sealed history as written. Only the standalone sentinel is a member.
UPDATE importDecisionHistory
SET payload = json_replace(payload, '$.under.below', 'Cut')
WHERE json_valid(payload) AND json_extract(payload, '$.under.below') = 'cut';

UPDATE importDraftFact
SET payload = json_replace(payload, '$.columns', (
  SELECT json_group_object(key, json(
    json_replace(value, '$.kind', COALESCE(
      (SELECT new FROM pclLiteralWords WHERE family = 'ColumnKind' AND old = json_extract(value, '$.kind')),
      json_extract(value, '$.kind')))
  )) FROM json_each(json_extract(payload, '$.columns'))
) || '')
WHERE kind = 'Fact' AND json_extract(payload, '$._tag') = 'Matched'
  AND json_valid(json_extract(payload, '$.columns'));

UPDATE importDraftFact
SET payload = json_replace(payload, '$.patch', (
  SELECT json_group_array(json(json_replace(value, '$.kind', COALESCE(
    (SELECT new FROM pclLiteralWords WHERE family = 'PatchKind' AND old = json_extract(value, '$.kind')),
    json_extract(value, '$.kind')), '$.choice', COALESCE(
    (SELECT new FROM pclLiteralWords WHERE family = 'StoredChoice' AND old = json_extract(value, '$.choice')),
    json_extract(value, '$.choice')))))
  FROM json_each(json_extract(payload, '$.patch'))
) || '')
WHERE kind = 'Fact' AND json_extract(payload, '$._tag') = 'Group'
  AND json_valid(json_extract(payload, '$.patch'));

UPDATE importWriteList
SET piece = (SELECT json_group_array(json(
  CASE
    WHEN json_extract(value, '$.json.stored') IN ('keep', 'replace') THEN json_replace(value, '$.json.stored',
      (SELECT new FROM pclLiteralWords WHERE family = 'StoredChoice' AND old = json_extract(value, '$.json.stored')))
    WHEN json_type(value, '$.json') = 'text' AND json_valid(json_extract(value, '$.json'))
      THEN json_replace(value, '$.json',
      json_replace(json_extract(value, '$.json'), '$.stored', COALESCE(
        (SELECT new FROM pclLiteralWords WHERE family = 'StoredChoice'
         AND old = json_extract(json_extract(value, '$.json'), '$.stored')),
        json_extract(json_extract(value, '$.json'), '$.stored'))) || '')
    ELSE value
  END
)) FROM json_each(piece))
WHERE list = 'Sets' AND json_valid(piece) AND json_type(piece) = 'array' AND json_array_length(piece) > 0;

UPDATE itemRow SET fields = json_replace(
  fields, '$.category', (SELECT new FROM pclLiteralWords WHERE family = 'Category' AND old = json_extract(fields, '$.category'))
)
WHERE json_valid(fields)
  AND json_extract(fields, '$.category') IN (SELECT old FROM pclLiteralWords WHERE family = 'Category');

UPDATE itemRow SET fields = json_replace(
  fields, '$.stocking.kind', (SELECT new FROM pclLiteralWords WHERE family = 'Stocking' AND old = json_extract(fields, '$.stocking.kind'))
)
WHERE json_valid(fields)
  AND json_extract(fields, '$.stocking.kind') IN (SELECT old FROM pclLiteralWords WHERE family = 'Stocking');

UPDATE itemRowCopy SET fields = json_replace(
  fields, '$.category', (SELECT new FROM pclLiteralWords WHERE family = 'Category' AND old = json_extract(fields, '$.category'))
)
WHERE json_valid(fields)
  AND json_extract(fields, '$.category') IN (SELECT old FROM pclLiteralWords WHERE family = 'Category');

UPDATE itemRowCopy SET fields = json_replace(
  fields, '$.stocking.kind', (SELECT new FROM pclLiteralWords WHERE family = 'Stocking' AND old = json_extract(fields, '$.stocking.kind'))
)
WHERE json_valid(fields)
  AND json_extract(fields, '$.stocking.kind') IN (SELECT old FROM pclLiteralWords WHERE family = 'Stocking');

-- A row piece is an ordered JSON array. Rewrites address only typed leaves of a planned row.
UPDATE confirmPlanPiece
SET payload = (
  SELECT json_group_array(json(
    json_replace(row.value,
      '$.status', COALESCE(
        (SELECT new FROM pclLiteralWords WHERE family = 'PlannedStatus' AND old = json_extract(row.value, '$.status')),
        json_extract(row.value, '$.status')),
      '$.item.category', COALESCE(
        (SELECT new FROM pclLiteralWords WHERE family = 'Category' AND old = json_extract(row.value, '$.item.category')),
        json_extract(row.value, '$.item.category')),
      '$.item.stocking.kind', COALESCE(
        (SELECT new FROM pclLiteralWords
         WHERE family = 'Stocking' AND old = json_extract(row.value, '$.item.stocking.kind')),
        json_extract(row.value, '$.item.stocking.kind')),
      '$.decidedBy.kind', COALESCE(
        (SELECT new FROM pclLiteralWords
         WHERE family = 'Decider' AND old = json_extract(row.value, '$.decidedBy.kind')),
        json_extract(row.value, '$.decidedBy.kind')),
      '$.changes', json((
        SELECT json_group_array(json(json_replace(change.value,
          '$.change.how', COALESCE(
            (SELECT new FROM pclLiteralWords
             WHERE family = 'ChangeHow' AND old = json_extract(change.value, '$.change.how')),
            json_extract(change.value, '$.change.how')),
          '$.change.source', COALESCE(
            (SELECT new FROM pclLiteralWords
             WHERE family = 'Source' AND old = json_extract(change.value, '$.change.source')),
            json_extract(change.value, '$.change.source')),
          '$.change.confidence', COALESCE(
            (SELECT new FROM pclLiteralWords
             WHERE family = 'Confidence' AND old = json_extract(change.value, '$.change.confidence')),
            json_extract(change.value, '$.change.confidence')))))
        FROM json_each(row.value, '$.changes') AS change
      ))
    )
  )) FROM json_each(confirmPlanPiece.payload) AS row
)
WHERE kind = 'Rows' AND json_valid(payload);

DROP TABLE pclLiteralWords;

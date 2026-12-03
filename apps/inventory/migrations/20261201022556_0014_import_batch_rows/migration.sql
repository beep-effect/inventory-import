-- ImportBatchStore's tables: what the ImportBatches projection writes from each import's events, kept apart from
-- today's `importBatch`, `importOutcome`, `importChange` and `activity`, which today's confirm and take-back keep
-- writing and the Result step keeps reading (decision of 2026-11-30, "Tables of its own"). The projection's markers
-- are rows of `projectionMarker` with projection 'ImportBatches', the import in `importId`.
-- importFileRow is each staged import's file name, which its lines name.
-- importBatchRow is each confirm by its command id: who and when, its four counts once its items are written (NULL
-- before), and its take-back once one is recorded, with the take-back's three counts once its walk is (NULL before).
-- importOutcomeRow is each row of the file's outcome, the latest confirm's, by row then part.
-- importChangeRow is every value a confirm wrote that differs from the file, the change as JSON.
-- importLineRow is the confirm's and the take-back's Activity line, in `activity`'s columns, keyed by a UUID worked
-- out from the place of the event that wrote it.

CREATE TABLE importFileRow (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  fileName TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId)
);

CREATE TABLE importBatchRow (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  id TEXT NOT NULL,
  importId TEXT NOT NULL,
  confirmedById TEXT NOT NULL,
  confirmedByName TEXT NOT NULL,
  confirmedAt TEXT NOT NULL,
  created INTEGER CHECK (created >= 0),
  updated INTEGER CHECK (updated >= 0),
  already INTEGER CHECK (already >= 0),
  notImported INTEGER CHECK (notImported >= 0),
  takeBackId TEXT,
  takeBackChange INTEGER,
  takenBackById TEXT,
  takenBackByName TEXT,
  takenBackAt TEXT,
  removed INTEGER CHECK (removed >= 0),
  restored INTEGER CHECK (restored >= 0),
  kept INTEGER CHECK (kept >= 0),
  PRIMARY KEY (organizationId, id),
  CHECK ((created IS NULL) = (updated IS NULL) AND (created IS NULL) = (already IS NULL)
    AND (created IS NULL) = (notImported IS NULL)),
  CHECK ((takeBackId IS NULL) = (takenBackAt IS NULL) AND (takeBackId IS NULL) = (takeBackChange IS NULL)),
  CHECK ((removed IS NULL) = (restored IS NULL) AND (removed IS NULL) = (kept IS NULL)
    AND (takeBackId IS NOT NULL OR removed IS NULL))
);
CREATE INDEX importBatchRow_import ON importBatchRow (organizationId, importId, confirmedAt);

CREATE TABLE importOutcomeRow (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  rowNumber INTEGER NOT NULL CHECK (rowNumber >= 1),
  part INTEGER NOT NULL CHECK (part >= 0),
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('created', 'updated', 'already', 'notImported', 'takenBack')),
  reason TEXT NOT NULL,
  decidedBy TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId, rowNumber, part)
);

CREATE TABLE importChangeRow (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  batch TEXT NOT NULL,
  rowNumber INTEGER NOT NULL CHECK (rowNumber >= 1),
  part INTEGER NOT NULL CHECK (part >= 0),
  sku TEXT NOT NULL,
  field TEXT NOT NULL,
  how TEXT NOT NULL,
  change TEXT NOT NULL,
  decidedByName TEXT,
  at TEXT NOT NULL,
  PRIMARY KEY (organizationId, batch, rowNumber, part, field)
);
CREATE INDEX importChangeRow_import ON importChangeRow (organizationId, importId, how);

CREATE TABLE importLineRow (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  id TEXT NOT NULL,
  actorId TEXT NOT NULL,
  actorName TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  createdAt TEXT NOT NULL,
  PRIMARY KEY (organizationId, id)
);
CREATE INDEX importLineRow_createdAt ON importLineRow (organizationId, createdAt DESC);

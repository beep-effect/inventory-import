-- DraftStore's additive projection storage.
-- projectionMarker guards each write; importId lets a retry find its organization after removal.
-- importDraft.draftUploadJson records the start's Activity payload (and distinguishes a projected start);
-- read uses it with fileName and needsAtStart, and organizationOf uses it to identify a projected start.
-- importDraft.draftChange and draftStanding are the place returned by read.
-- importDecision.draftHolds names the change that shaped the projected row returned by read.
-- importDraftFact stores append-only facts for facts and the original row acts for the projection's audit history.
-- importDecisionHistory holds the current history snapshot for mySteps and undoLevel.
-- importDraftTakenBack stores the distinct parts named by a match, for read.

CREATE TABLE projectionMarker (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  projection TEXT NOT NULL,
  stream TEXT NOT NULL,
  seq INTEGER NOT NULL,
  importId TEXT NOT NULL,
  PRIMARY KEY (organizationId, projection, stream, seq)
);
CREATE INDEX projectionMarker_import ON projectionMarker (organizationId, projection, importId);

ALTER TABLE importDraft ADD COLUMN draftUploadJson TEXT;
ALTER TABLE importDraft ADD COLUMN draftChange INTEGER NOT NULL DEFAULT 0;
ALTER TABLE importDraft ADD COLUMN draftStanding TEXT NOT NULL DEFAULT 'open'
  CHECK (draftStanding IN ('open', 'imported', 'takenBack', 'removed'));
ALTER TABLE importDecision ADD COLUMN draftHolds INTEGER;

CREATE TABLE importDraftFact (
  organizationId TEXT NOT NULL,
  importId TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('fact', 'act')),
  stream TEXT NOT NULL,
  seq INTEGER NOT NULL,
  position INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId, kind, stream, seq, position),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft (organizationId, id)
);

CREATE TABLE importDecisionHistory (
  organizationId TEXT NOT NULL,
  importId TEXT NOT NULL,
  position INTEGER NOT NULL,
  memberId TEXT NOT NULL,
  changeNumber INTEGER NOT NULL,
  latestChange INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId, position),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft (organizationId, id),
  FOREIGN KEY (organizationId, memberId) REFERENCES member (organizationId, id)
);
CREATE INDEX importDecisionHistory_steps ON importDecisionHistory
  (organizationId, importId, memberId, latestChange DESC, position);
CREATE INDEX importDecisionHistory_undo ON importDecisionHistory
  (organizationId, importId, memberId, changeNumber, position);

CREATE TABLE importDraftTakenBack (
  organizationId TEXT NOT NULL,
  importId TEXT NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId, payload),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft (organizationId, id)
);

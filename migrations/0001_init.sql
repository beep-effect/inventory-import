-- The database, from empty, in one file: sign-in, tenants, the import and the records it creates, the day's model
-- calls and the records' search index. A later change is a new numbered file after this one; a local database made by
-- an earlier version of this file is made again with `bun run db:reset`. The parts keep this order, which matters in
-- one place: Better Auth's tables come first, so a member can reference its sign-in account.
--
-- Two rules hold throughout. Every table of customer data has organizationId, its key and indexes start with it, and
-- it points at another tenant table by (organizationId, id), so SQL itself refuses a row of one organization that
-- names a row of another. And a statement ends at a semicolon that ends a line (a trigger's body ends on its END
-- line), so the file can be split into statements there.

-- ===================================================================================================================
-- 1. Sign-in: Better Auth's own tables, first, because `member.userId` below references `user`
-- ===================================================================================================================

-- Sign-in with Better Auth (docs/auth.md): its own tables, exactly as its migration planner writes them for SQLite.
-- `bun run auth:schema` prints anything its configuration still needs on top of migrations/, and
-- test/server/AuthSchema.slow.test.ts keeps that at nothing. `invitation` is the plugin's table; the app does not use it
-- (people are added from People), and its indexes are the ones Better Auth's performance guide asks for.
create table "user" ("id" text not null primary key, "name" text not null, "email" text not null unique, "emailVerified" integer not null, "image" text, "createdAt" date not null, "updatedAt" date not null);

create table "session" ("id" text not null primary key, "expiresAt" date not null, "token" text not null unique, "createdAt" date not null, "updatedAt" date not null, "ipAddress" text, "userAgent" text, "userId" text not null references "user" ("id") on delete cascade, "activeOrganizationId" text);

create table "account" ("id" text not null primary key, "accountId" text not null, "providerId" text not null, "userId" text not null references "user" ("id") on delete cascade, "accessToken" text, "refreshToken" text, "idToken" text, "accessTokenExpiresAt" date, "refreshTokenExpiresAt" date, "scope" text, "password" text, "createdAt" date not null, "updatedAt" date not null);

create table "verification" ("id" text not null primary key, "identifier" text not null, "value" text not null, "expiresAt" date not null, "createdAt" date not null, "updatedAt" date not null);

create table "invitation" ("id" text not null primary key, "organizationId" text not null references "organization" ("id") on delete cascade, "email" text not null, "role" text, "status" text not null, "expiresAt" date not null, "createdAt" date not null, "inviterId" text not null references "user" ("id") on delete cascade);

create table "rateLimit" ("id" text not null primary key, "key" text not null unique, "count" integer not null, "lastRequest" bigint not null);

create index "session_userId_idx" on "session" ("userId");

create index "account_userId_idx" on "account" ("userId");

create index "verification_identifier_idx" on "verification" ("identifier");

create index "invitation_organizationId_idx" on "invitation" ("organizationId");

create index "invitation_email_idx" on "invitation" ("email");

-- ===================================================================================================================
-- 2. Tenants: organizations, members, the activity trail, and the two seeded organizations
-- ===================================================================================================================

-- The tenants and who belongs to them. Every table of customer data has organizationId, its indexes start with it,
-- and it points at another tenant table by (organizationId, id), so SQL itself refuses a row of one organization
-- that names a row of another. `member` carries UNIQUE (organizationId, id) for exactly that reason.
--
-- `organization` and `member` are shared with Better Auth's organization plugin (src/server/authOptions.ts): their
-- columns are the ones it reads and writes, and scripts/auth-schema.mjs checks that nothing it needs is missing.

-- The tenant itself. `slug` and `createdAt` are the plugin's; the seeded organizations fill them in below.
CREATE TABLE organization (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  logo TEXT,
  createdAt DATE NOT NULL,
  metadata TEXT
);

CREATE UNIQUE INDEX organization_slug_uidx ON organization (slug);

-- A person in one organization. `userId` is their sign-in account; it is empty for a seeded person nobody has
-- signed in as yet, and for a member who was removed (`removedAt`): the row stays, because the audit trail, the
-- imports and the decisions they made point at it.
CREATE TABLE member (
  id TEXT NOT NULL PRIMARY KEY,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  userId TEXT REFERENCES "user" (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin', 'editor', 'viewer')),
  createdAt DATE NOT NULL,
  removedAt TEXT,
  UNIQUE (organizationId, id)
);

-- One membership per person per organization. The plugin checks this before inserting; the index makes it true.
CREATE UNIQUE INDEX member_organizationId_userId_uidx ON member (organizationId, userId);
-- Better Auth's own lookup of a person's memberships across organizations, which the sign-in needs before any
-- organization is known: the one index of a tenant table that does not start with organizationId.
CREATE INDEX member_userId_idx ON member (userId);

-- Append-only record of who did what and when. `agent` names the agent that acted for the person (src/server/Agent.ts);
-- null when the person did it themselves.
CREATE TABLE activity (
  id TEXT NOT NULL,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  actorId TEXT NOT NULL,
  actorName TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL,
  agent TEXT,
  createdAt TEXT NOT NULL,
  PRIMARY KEY (organizationId, id),
  FOREIGN KEY (organizationId, actorId) REFERENCES member (organizationId, id)
);

CREATE INDEX activity_org_createdAt ON activity (organizationId, createdAt DESC);

-- Two organizations and their people, so the app has someone to sign in as and a second tenant proves isolation.
-- They have no accounts: scripts/dev-accounts.sql links local test accounts to them, and never on a deployed copy.
INSERT INTO organization (id, name, slug, createdAt) VALUES
  ('org_prairie', 'Example Works (test)', 'org_prairie', '2026-11-01T00:00:00.000Z'),
  ('org_northline', 'Sample Supply Co. (test)', 'org_northline', '2026-11-01T00:00:00.000Z');

INSERT INTO member (id, organizationId, name, role, createdAt) VALUES
  ('mem_dana', 'org_prairie', 'Dana Whitfield', 'admin', '2026-11-01T00:00:00.000Z'),
  ('mem_marcus', 'org_prairie', 'Marcus Oyelaran', 'editor', '2026-11-01T00:00:00.001Z'),
  ('mem_priya', 'org_prairie', 'Priya Raman', 'viewer', '2026-11-01T00:00:00.002Z'),
  ('mem_elena', 'org_northline', 'Elena Sokolova', 'admin', '2026-11-01T00:00:00.003Z'),
  ('mem_tom', 'org_northline', 'Tom Becker', 'editor', '2026-11-01T00:00:00.004Z');

-- ===================================================================================================================
-- 3. Imports and records
-- ===================================================================================================================

-- Bringing a file in, and the records it creates. Every table here belongs to one organization: its key and its
-- indexes start with organizationId, and it names its parent by (organizationId, id), so an upload, an import, a
-- confirm or a record can only ever point at rows of its own organization.

-- A file on its way in, sent in pieces so a large one never blocks a screen or a request. An upload is not an
-- import: nothing but the upload endpoints reads these two tables, and an upload becomes an importDraft (with the
-- same id) only whole, in the batch that deletes it from here. A cancelled upload is deleted at once; one left
-- unfinished is deleted by its organization's next upload after an hour. `requestKey` is chosen by the browser for
-- each file it starts to send, so a begin sent twice (a retry after a lost answer) starts one upload, not two.
CREATE TABLE importUpload (
  id TEXT NOT NULL,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  actorId TEXT NOT NULL,
  actorName TEXT NOT NULL,
  requestKey TEXT NOT NULL,
  fileName TEXT NOT NULL,
  -- The staged file without its rows (StagedHead), as JSON: the same value importDraft.headJson will hold.
  headJson TEXT NOT NULL,
  rowCount INTEGER NOT NULL,
  chunkCount INTEGER NOT NULL,
  createdAt TEXT NOT NULL,
  PRIMARY KEY (organizationId, id),
  UNIQUE (organizationId, actorId, requestKey),
  FOREIGN KEY (organizationId, actorId) REFERENCES member (organizationId, id)
);

CREATE INDEX importUpload_org ON importUpload (organizationId, createdAt);

-- One piece of an upload's rows. The primary key is what makes sending a piece again harmless.
CREATE TABLE importUploadChunk (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  uploadId TEXT NOT NULL,
  seq INTEGER NOT NULL,
  rowCount INTEGER NOT NULL,
  rowsJson TEXT NOT NULL,
  PRIMARY KEY (organizationId, uploadId, seq),
  FOREIGN KEY (organizationId, uploadId) REFERENCES importUpload (organizationId, id)
);

-- A file being brought in. headJson is the file's name, sheet, columns and the reader's notes; the rows are in
-- importChunk. Nothing here is a record: records are written only by a confirm, which flips status to 'imported' in
-- the same atomic batch; a take-back flips it to 'takenBack'. `revision` goes up with every saved decision, so a
-- screen can tell that the draft changed somewhere else; `needsAtStart` is the "of 42" in "12 of 42 decided";
-- `choicesJson` is which file column people gave to a field.
CREATE TABLE importDraft (
  id TEXT NOT NULL,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  actorId TEXT NOT NULL,
  actorName TEXT NOT NULL,
  fileName TEXT NOT NULL,
  headJson TEXT NOT NULL,
  rowCount INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('open', 'imported', 'takenBack')),
  importedBy TEXT,
  importedAt TEXT,
  revision INTEGER NOT NULL DEFAULT 0,
  needsAtStart INTEGER NOT NULL DEFAULT 0,
  choicesJson TEXT NOT NULL DEFAULT '[]',
  createdAt TEXT NOT NULL,
  PRIMARY KEY (organizationId, id),
  FOREIGN KEY (organizationId, actorId) REFERENCES member (organizationId, id)
);

CREATE INDEX importDraft_org ON importDraft (organizationId, status, createdAt DESC);

-- The file's rows, 500 to a chunk, as JSON. A D1 value may hold 2 MB at most, so a file is never one value.
CREATE TABLE importChunk (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  seq INTEGER NOT NULL,
  rowsJson TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId, seq),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft (organizationId, id)
);

-- The draft of a review: what the person has decided about each row, saved as it is decided, so a refresh or
-- another device finds it. One row per file row, so two people (or two tabs) deciding different rows never
-- overwrite each other, and each decision keeps the name of whoever made it.
CREATE TABLE importDecision (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  rowId TEXT NOT NULL,
  decisionJson TEXT NOT NULL,
  decidedById TEXT NOT NULL,
  decidedByName TEXT NOT NULL,
  updatedAt TEXT NOT NULL,
  PRIMARY KEY (organizationId, importId, rowId),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft (organizationId, id),
  FOREIGN KEY (organizationId, decidedById) REFERENCES member (organizationId, id)
);

-- One confirm of an import: who confirmed it and when, and what it did, counted from the rows it stored in the same
-- batch. A take-back of the import marks the confirms it reversed (takeBackId, the same for every confirm one
-- take-back reversed) with who took them back and when, how many of their records it removed, and how many it kept
-- because someone had changed them since. A confirm with takenBackAt null is in force.
CREATE TABLE importBatch (
  id TEXT NOT NULL,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  confirmedById TEXT NOT NULL,
  confirmedByName TEXT NOT NULL,
  confirmedAt TEXT NOT NULL,
  created INTEGER NOT NULL DEFAULT 0,
  already INTEGER NOT NULL DEFAULT 0,
  notImported INTEGER NOT NULL DEFAULT 0,
  takeBackId TEXT,
  takenBackById TEXT,
  takenBackByName TEXT,
  takenBackAt TEXT,
  removed INTEGER NOT NULL DEFAULT 0,
  kept INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (organizationId, id),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft (organizationId, id),
  FOREIGN KEY (organizationId, confirmedById) REFERENCES member (organizationId, id),
  FOREIGN KEY (organizationId, takenBackById) REFERENCES member (organizationId, id),
  CHECK ((takeBackId IS NULL) = (takenBackAt IS NULL))
);

CREATE INDEX importBatch_import ON importBatch (organizationId, importId, confirmedAt);
CREATE INDEX importBatch_takeBack ON importBatch (organizationId, takeBackId);

-- One record of one organization. codeKey is the code without spaces, upper-cased: the unique index on it is what
-- makes "one record per code" and "a second import adds nothing" true. A price is whole cents; a date is ISO text.
-- importId, batchId, sourceRow and sourcePart say which file row, which of its records (0 when the row is one
-- record, 1, 2, ... when it holds several) and which confirm a record came from, so a result can tell "created by
-- this import" from "was there" and a take-back removes exactly what one confirm created. `revision` is
-- 1 as created and goes up with every edit: a record a take-back may remove is one still at revision 1. The unit's
-- list is the Schema's (src/domain/Record.ts), which decodes every row before it is written.
CREATE TABLE record (
  id TEXT NOT NULL,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  code TEXT NOT NULL,
  codeKey TEXT NOT NULL,
  name TEXT NOT NULL,
  quantity REAL NOT NULL,
  unit TEXT NOT NULL,
  priceCents INTEGER,
  date TEXT NOT NULL,
  note TEXT,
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
  UNIQUE (organizationId, codeKey),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft (organizationId, id),
  FOREIGN KEY (organizationId, batchId) REFERENCES importBatch (organizationId, id),
  FOREIGN KEY (organizationId, createdById) REFERENCES member (organizationId, id),
  FOREIGN KEY (organizationId, updatedById) REFERENCES member (organizationId, id)
);

CREATE INDEX record_import ON record (organizationId, importId, sourceRow, sourcePart);
CREATE INDEX record_batch ON record (organizationId, batchId, sourceRow, sourcePart);

-- The Records table's own order (by code, ignoring case, the id breaking ties; src/server/Records.ts), so a page is
-- read off the index instead of every record of the organization being sorted to return ten. Read backwards for
-- code Z to A. The only other index on `record` on purpose: each one is paid at every confirm and take-back, and
-- with no statistics SQLite may pick a new one for a scan it does not suit; check the plans before adding another.
CREATE INDEX record_org_code ON record (organizationId, code COLLATE NOCASE, id);

-- What the confirms did with each row of the file: created a record, found the code already there, did not import
-- it (with the reason), or created a record a take-back then removed. One row per record of the file (`part` 0 when
-- its row is one record, 1, 2, ... when the row holds several), so the result survives a reload and can be
-- downloaded; a later confirm of the same import writes over it.
CREATE TABLE importOutcome (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  rowNumber INTEGER NOT NULL,
  part INTEGER NOT NULL DEFAULT 0,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('created', 'already', 'notImported', 'takenBack')),
  reason TEXT NOT NULL,
  decidedBy TEXT CHECK (decidedBy IN ('person', 'nobody')),
  decidedByName TEXT,
  PRIMARY KEY (organizationId, importId, rowNumber, part),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft (organizationId, id)
);

-- Every value a confirm wrote that differs from the file: what it was, what it became, where the new value came
-- from (a rule or the person) and who put it in force. Written by the confirm, in the same batch as the
-- records, so the record cannot disagree with them; kept when the confirm is taken back, which the Activity page says.
CREATE TABLE importChange (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  importId TEXT NOT NULL,
  batchId TEXT NOT NULL,
  rowNumber INTEGER NOT NULL,
  part INTEGER NOT NULL DEFAULT 0,
  code TEXT NOT NULL,
  field TEXT NOT NULL,
  fromValue TEXT NOT NULL,
  toValue TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('rule', 'person')),
  decidedBy TEXT NOT NULL CHECK (decidedBy IN ('person', 'rule')),
  decidedByName TEXT,
  how TEXT NOT NULL,
  basis TEXT,
  confidence TEXT CHECK (confidence IN ('high', 'medium', 'low')),
  createdAt TEXT NOT NULL,
  PRIMARY KEY (organizationId, batchId, rowNumber, part, field),
  FOREIGN KEY (organizationId, importId) REFERENCES importDraft (organizationId, id),
  FOREIGN KEY (organizationId, batchId) REFERENCES importBatch (organizationId, id)
);

CREATE INDEX importChange_org ON importChange (organizationId, createdAt DESC);
-- An import's changes, found by the import: removing an import deletes them, and its foreign key is checked, without
-- reading every change of the organization.
CREATE INDEX importChange_import ON importChange (organizationId, importId);

-- ===================================================================================================================
-- 4. The day's model calls
-- ===================================================================================================================

-- One row per model call an organization is allowed to make, written BEFORE the call. The day's allowance is
-- counted here, so a call that fails or times out still counts, and two requests cannot both take the last one.
CREATE TABLE modelCall (
  id TEXT NOT NULL,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  actorId TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('view', 'check')),
  createdAt TEXT NOT NULL,
  PRIMARY KEY (organizationId, id),
  FOREIGN KEY (organizationId, actorId) REFERENCES member (organizationId, id)
);

CREATE INDEX modelCall_org ON modelCall (organizationId, createdAt DESC);

-- ===================================================================================================================
-- 5. Finding a person by email
-- ===================================================================================================================

-- People are added by the email they signed up with, matched whatever its case (src/server/People.ts compares
-- lower(email)). Without this index that comparison reads every user.
CREATE INDEX user_email_lower_idx ON "user" (lower(email));

-- ===================================================================================================================
-- 6. The Records search index
-- ===================================================================================================================

-- The Records page's search box: a full-text index over the text a person looks a record up by (its name, code and
-- note), kept in step with the record table by triggers, so every writer (a confirm, an edit, a take-back, and
-- any written later) keeps it current without knowing it is there.
--
-- FTS5 with the trigram tokenizer finds a run of three or more characters anywhere in a value ("brack" in "bracket",
-- "BRK-0" in "BRK-040"), ignoring case and, with remove_diacritics, accents ("ecrou" finds "Écrou"). Both were
-- checked in the local D1 before this file was written; the search falls back to nothing else.
--
-- The rules not to break: every query of this table also says `organizationId = ?` and joins back to a record of the
-- same organization, so one organization never matches another's rows; and a row here is the record's row by rowid,
-- written, changed and deleted only by the triggers below. If the record table were ever rebuilt with new rowids, the
-- index is rebuilt by emptying it (`DELETE FROM recordSearch`) and running the last statement of this file again.
CREATE VIRTUAL TABLE recordSearch USING fts5(
  name,
  code,
  note,
  organizationId UNINDEXED,
  recordId UNINDEXED,
  tokenize = 'trigram remove_diacritics 1'
);

-- Each trigger's one statement ends on its END line, so the file splits into statements at a semicolon that ends a
-- line; wrangler, which applies them locally and deployed, reads both.
CREATE TRIGGER record_search_insert AFTER INSERT ON record BEGIN
  INSERT INTO recordSearch (rowid, name, code, note, organizationId, recordId)
  VALUES (new.rowid, new.name, new.code, COALESCE(new.note, ''), new.organizationId, new.id); END;

CREATE TRIGGER record_search_update AFTER UPDATE OF name, code, note ON record BEGIN
  UPDATE recordSearch SET name = new.name, code = new.code, note = COALESCE(new.note, '')
  WHERE rowid = old.rowid; END;

CREATE TRIGGER record_search_delete AFTER DELETE ON record BEGIN
  DELETE FROM recordSearch WHERE rowid = old.rowid; END;

-- The records there already. Run again after emptying the index, it rebuilds it.
INSERT INTO recordSearch (rowid, name, code, note, organizationId, recordId)
SELECT rowid, name, code, COALESCE(note, ''), organizationId, id FROM record;

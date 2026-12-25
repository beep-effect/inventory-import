-- Drop what an import stored for the confirm that carried a screen's decisions with it. The catalog's model holds a
-- person's decisions now, and a confirm sends its press only, so nothing writes or reads these any more:
--   importDecision.savedRevision, lastSavedById, lastSavedRevision: at which revision, and by whom, a decision was
--     last saved. importDecisionHistory holds who made each decision and with which change.
--   importDraft.saves: the count of those saves. importDraft.draftChange numbers the model's changes.
--   importDraft.takenBackFrom: the revision a match's take-backs counted from. A decision names the matching it was
--     made on, in the model.
--   importWriteList: the long lists of one confirm, held while its batch ran and deleted in the same batch.
-- A column with a named check goes only by building the table again, on 0008's pattern: every other column and each
-- rowid is kept. Every reference to importDraft is NO ACTION, so each resolves again when the rows are back in this
-- batch, under defer_foreign_keys. No table refers to importDecision or importWriteList, and no trigger is on the
-- three. A stored row that breaks a check stops the migration and changes nothing.
PRAGMA defer_foreign_keys = true;

DROP TABLE "importWriteList";

CREATE TABLE "importDecision_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "rowId", "decisionJson", "decidedById", "decidedByName", "updatedAt", "draftHolds" FROM "importDecision";

DROP TABLE "importDecision";

CREATE TABLE `importDecision` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`rowId` text NOT NULL,
	`decisionJson` text NOT NULL,
	`decidedById` text NOT NULL,
	`decidedByName` text NOT NULL,
	`updatedAt` text NOT NULL,
	`draftHolds` integer,
	CONSTRAINT `importDecision_pk` PRIMARY KEY(`organizationId`, `importId`, `rowId`),
	CONSTRAINT `fk_importDecision_organizationId_decidedById_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`decidedById`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_importDecision_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT `fk_importDecision_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importDecision_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importDecision_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "importDecision_rowId_encoded" CHECK(typeof("rowId") = 'text'),
	CONSTRAINT "importDecision_decisionJson_encoded" CHECK(typeof("decisionJson") = 'text'),
	CONSTRAINT "importDecision_decidedById_encoded" CHECK(typeof("decidedById") = 'text'),
	CONSTRAINT "importDecision_decidedByName_encoded" CHECK(typeof("decidedByName") = 'text'),
	CONSTRAINT "importDecision_updatedAt_encoded" CHECK(typeof("updatedAt") = 'text'),
	CONSTRAINT "importDecision_draftHolds_encoded" CHECK("draftHolds" IS NULL OR typeof("draftHolds") = 'integer')
);

INSERT INTO "importDecision" (rowid, "organizationId", "importId", "rowId", "decisionJson", "decidedById", "decidedByName", "updatedAt", "draftHolds")
SELECT savedRowid, "organizationId", "importId", "rowId", "decisionJson", "decidedById", "decidedByName", "updatedAt", "draftHolds" FROM "importDecision_saved" ORDER BY savedRowid;

DROP TABLE "importDecision_saved";

CREATE TABLE "importDraft_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "actorId", "actorName", "fileName", "headJson", "rowCount", "status", "importedBy", "importedAt", "revision", "needsAtStart", "choicesJson", "createdAt", "movesJson", "takenBackJson", "draftUploadJson", "draftChange", "draftStanding" FROM "importDraft";

DROP TABLE "importDraft";

CREATE TABLE `importDraft` (
	`id` text NOT NULL,
	`organizationId` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`fileName` text NOT NULL,
	`headJson` text NOT NULL,
	`rowCount` integer NOT NULL,
	`status` text NOT NULL,
	`importedBy` text,
	`importedAt` text,
	`revision` integer DEFAULT 0 NOT NULL,
	`needsAtStart` integer DEFAULT 0 NOT NULL,
	`choicesJson` text DEFAULT '[]' NOT NULL,
	`createdAt` text NOT NULL,
	`movesJson` text DEFAULT '[]' NOT NULL,
	`takenBackJson` text DEFAULT '[]' NOT NULL,
	`draftUploadJson` text,
	`draftChange` integer DEFAULT 0 NOT NULL,
	`draftStanding` text DEFAULT 'Open' NOT NULL,
	CONSTRAINT `importDraft_pk` PRIMARY KEY(`organizationId`, `id`),
	CONSTRAINT `fk_importDraft_organizationId_actorId_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`actorId`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_importDraft_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importDraft_id_encoded" CHECK(typeof("id") = 'text'),
	CONSTRAINT "importDraft_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importDraft_actorId_encoded" CHECK(typeof("actorId") = 'text'),
	CONSTRAINT "importDraft_actorName_encoded" CHECK(typeof("actorName") = 'text'),
	CONSTRAINT "importDraft_fileName_encoded" CHECK(typeof("fileName") = 'text'),
	CONSTRAINT "importDraft_headJson_encoded" CHECK((typeof("headJson") = 'text' AND "headJson" IN ('')) OR typeof("headJson") = 'text'),
	CONSTRAINT "importDraft_rowCount_encoded" CHECK(typeof("rowCount") = 'integer'),
	CONSTRAINT "importDraft_status_encoded" CHECK(typeof("status") = 'text' AND "status" IN ('Open', 'Imported', 'TakenBack')),
	CONSTRAINT "importDraft_importedBy_encoded" CHECK("importedBy" IS NULL OR typeof("importedBy") = 'text'),
	CONSTRAINT "importDraft_importedAt_encoded" CHECK("importedAt" IS NULL OR typeof("importedAt") = 'text'),
	CONSTRAINT "importDraft_revision_encoded" CHECK(typeof("revision") = 'integer'),
	CONSTRAINT "importDraft_needsAtStart_encoded" CHECK(typeof("needsAtStart") = 'integer'),
	CONSTRAINT "importDraft_choicesJson_encoded" CHECK(typeof("choicesJson") = 'text'),
	CONSTRAINT "importDraft_createdAt_encoded" CHECK(typeof("createdAt") = 'text'),
	CONSTRAINT "importDraft_movesJson_encoded" CHECK(typeof("movesJson") = 'text'),
	CONSTRAINT "importDraft_takenBackJson_encoded" CHECK(typeof("takenBackJson") = 'text'),
	CONSTRAINT "importDraft_draftUploadJson_encoded" CHECK("draftUploadJson" IS NULL OR typeof("draftUploadJson") = 'text'),
	CONSTRAINT "importDraft_draftChange_encoded" CHECK(typeof("draftChange") = 'integer'),
	CONSTRAINT "importDraft_draftStanding_encoded" CHECK(typeof("draftStanding") = 'text' AND "draftStanding" IN ('Open', 'Imported', 'TakenBack', 'Removed')),
	CONSTRAINT "importDraft_status_known" CHECK("status" IN ('Open', 'Imported', 'TakenBack')),
	CONSTRAINT "importDraft_draftStanding_known" CHECK("draftStanding" IN ('Open', 'Imported', 'TakenBack', 'Removed'))
);

INSERT INTO "importDraft" (rowid, "id", "organizationId", "actorId", "actorName", "fileName", "headJson", "rowCount", "status", "importedBy", "importedAt", "revision", "needsAtStart", "choicesJson", "createdAt", "movesJson", "takenBackJson", "draftUploadJson", "draftChange", "draftStanding")
SELECT savedRowid, "id", "organizationId", "actorId", "actorName", "fileName", "headJson", "rowCount", "status", "importedBy", "importedAt", "revision", "needsAtStart", "choicesJson", "createdAt", "movesJson", "takenBackJson", "draftUploadJson", "draftChange", "draftStanding" FROM "importDraft_saved" ORDER BY savedRowid;

DROP TABLE "importDraft_saved";

CREATE INDEX `importDraft_org` ON `importDraft` (`organizationId`,`status`,"createdAt" desc);

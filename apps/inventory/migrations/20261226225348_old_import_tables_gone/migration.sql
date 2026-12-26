-- Drop the tables the import's old writer kept, and the four columns of importDraft that only it needed. The catalog's
-- model writes and answers every import, so nothing reads these any more:
--   importBatch, importOutcome, importChange: a confirm, its outcomes and its changes. importBatchRow, importOutcomeRow
--     and importChangeRow hold them for the model, and importLineRow and activity hold the lines a person reads.
--   importReplaced, item, itemSearch: the items, the copies a take-back put back, and the search over them. itemRow,
--     itemRowCopy and itemRowSearch hold them for the model.
--   importWriteList: the lists one write of the old writer staged for itself.
--   importDraft.status, importedBy, importedAt, revision: draftStanding, importBatchRow and draftChange say these.
-- What only these tables hold is not copied: such imports and items are retired. The rows of activity stay as they are.
-- A column with a named check goes only by building the table again, on 0008's pattern: every other column and each
-- rowid is kept. Every reference to importDraft is NO ACTION, so each resolves again when the rows are back in this
-- batch, under defer_foreign_keys. A stored row that breaks a check stops the migration and changes nothing.
PRAGMA defer_foreign_keys = true;--> statement-breakpoint
DROP TRIGGER "item_search_insert";--> statement-breakpoint
DROP TRIGGER "item_search_update";--> statement-breakpoint
DROP TRIGGER "item_search_delete";--> statement-breakpoint
DROP TABLE "itemSearch";--> statement-breakpoint
DROP TABLE "importReplaced";--> statement-breakpoint
DROP TABLE "importChange";--> statement-breakpoint
DROP TABLE "item";--> statement-breakpoint
DROP TABLE "importOutcome";--> statement-breakpoint
DROP TABLE "importWriteList";--> statement-breakpoint
DROP TABLE "importBatch";--> statement-breakpoint
CREATE TABLE "importDraft_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "actorId", "actorName", "fileName", "headJson", "rowCount", "needsAtStart", "choicesJson", "createdAt", "movesJson", "takenBackJson", "draftUploadJson", "draftChange", "draftStanding" FROM "importDraft";--> statement-breakpoint
DROP TABLE "importDraft";--> statement-breakpoint
CREATE TABLE `importDraft` (
	`id` text NOT NULL,
	`organizationId` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`fileName` text NOT NULL,
	`headJson` text NOT NULL,
	`rowCount` integer NOT NULL,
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
	CONSTRAINT "importDraft_needsAtStart_encoded" CHECK(typeof("needsAtStart") = 'integer'),
	CONSTRAINT "importDraft_choicesJson_encoded" CHECK(typeof("choicesJson") = 'text'),
	CONSTRAINT "importDraft_createdAt_encoded" CHECK(typeof("createdAt") = 'text'),
	CONSTRAINT "importDraft_movesJson_encoded" CHECK(typeof("movesJson") = 'text'),
	CONSTRAINT "importDraft_takenBackJson_encoded" CHECK(typeof("takenBackJson") = 'text'),
	CONSTRAINT "importDraft_draftUploadJson_encoded" CHECK("draftUploadJson" IS NULL OR typeof("draftUploadJson") = 'text'),
	CONSTRAINT "importDraft_draftChange_encoded" CHECK(typeof("draftChange") = 'integer'),
	CONSTRAINT "importDraft_draftStanding_encoded" CHECK(typeof("draftStanding") = 'text' AND "draftStanding" IN ('Open', 'Imported', 'TakenBack', 'Removed')),
	CONSTRAINT "importDraft_draftStanding_known" CHECK("draftStanding" IN ('Open', 'Imported', 'TakenBack', 'Removed'))
);--> statement-breakpoint
INSERT INTO "importDraft" (rowid, "id", "organizationId", "actorId", "actorName", "fileName", "headJson", "rowCount", "needsAtStart", "choicesJson", "createdAt", "movesJson", "takenBackJson", "draftUploadJson", "draftChange", "draftStanding")
SELECT savedRowid, "id", "organizationId", "actorId", "actorName", "fileName", "headJson", "rowCount", "needsAtStart", "choicesJson", "createdAt", "movesJson", "takenBackJson", "draftUploadJson", "draftChange", "draftStanding" FROM "importDraft_saved" ORDER BY savedRowid;--> statement-breakpoint
DROP TABLE "importDraft_saved";--> statement-breakpoint
CREATE INDEX `importDraft_standing` ON `importDraft` (`organizationId`,`draftStanding`,"createdAt" desc);

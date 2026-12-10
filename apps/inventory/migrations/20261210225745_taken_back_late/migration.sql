-- Add importBatch.takenBackLate: 1 on each confirm whose take-back the server finished on a read or a reopen, after
-- the take-back's request was cut off between the catalog's model and D1; 0 on every confirm already stored and on
-- every take-back its own press finished. Its derived check holds 0 or 1. SQLite adds a CHECK only by building the
-- table again, on 0008's pattern: every column and rowid is kept (rowid breaks a tie in the order of an import's
-- confirms). item, importReplaced and importChange refer to importBatch with NO ACTION only, so each reference
-- resolves again when the rows are back in this batch, under defer_foreign_keys. No trigger is on importBatch. A
-- stored row that breaks a check stops the migration and changes nothing.
PRAGMA defer_foreign_keys = true;

CREATE TABLE "importBatch_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "importId", "confirmedById", "confirmedByName", "confirmedAt", "created", "updated", "already", "notImported", "takeBackId", "takenBackById", "takenBackByName", "takenBackAt", "removed", "restored", "kept", "locale", "catalogHash" FROM "importBatch";

DROP TABLE "importBatch";

CREATE TABLE `importBatch` (
	`id` text NOT NULL,
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`confirmedById` text NOT NULL,
	`confirmedByName` text NOT NULL,
	`confirmedAt` text NOT NULL,
	`created` integer DEFAULT 0 NOT NULL,
	`updated` integer DEFAULT 0 NOT NULL,
	`already` integer DEFAULT 0 NOT NULL,
	`notImported` integer DEFAULT 0 NOT NULL,
	`takeBackId` text,
	`takenBackById` text,
	`takenBackByName` text,
	`takenBackAt` text,
	`removed` integer DEFAULT 0 NOT NULL,
	`restored` integer DEFAULT 0 NOT NULL,
	`kept` integer DEFAULT 0 NOT NULL,
	`takenBackLate` integer DEFAULT 0 NOT NULL,
	`locale` text,
	`catalogHash` text,
	CONSTRAINT `importBatch_pk` PRIMARY KEY(`organizationId`, `id`),
	CONSTRAINT `fk_importBatch_organizationId_takenBackById_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`takenBackById`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_importBatch_organizationId_confirmedById_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`confirmedById`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_importBatch_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT `fk_importBatch_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importBatch_id_encoded" CHECK(typeof("id") = 'text'),
	CONSTRAINT "importBatch_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importBatch_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "importBatch_confirmedById_encoded" CHECK(typeof("confirmedById") = 'text'),
	CONSTRAINT "importBatch_confirmedByName_encoded" CHECK(typeof("confirmedByName") = 'text'),
	CONSTRAINT "importBatch_confirmedAt_encoded" CHECK(typeof("confirmedAt") = 'text'),
	CONSTRAINT "importBatch_created_encoded" CHECK(typeof("created") = 'integer'),
	CONSTRAINT "importBatch_updated_encoded" CHECK(typeof("updated") = 'integer'),
	CONSTRAINT "importBatch_already_encoded" CHECK(typeof("already") = 'integer'),
	CONSTRAINT "importBatch_notImported_encoded" CHECK(typeof("notImported") = 'integer'),
	CONSTRAINT "importBatch_takeBackId_encoded" CHECK("takeBackId" IS NULL OR typeof("takeBackId") = 'text'),
	CONSTRAINT "importBatch_takenBackById_encoded" CHECK("takenBackById" IS NULL OR typeof("takenBackById") = 'text'),
	CONSTRAINT "importBatch_takenBackByName_encoded" CHECK("takenBackByName" IS NULL OR typeof("takenBackByName") = 'text'),
	CONSTRAINT "importBatch_takenBackAt_encoded" CHECK("takenBackAt" IS NULL OR typeof("takenBackAt") = 'text'),
	CONSTRAINT "importBatch_removed_encoded" CHECK(typeof("removed") = 'integer'),
	CONSTRAINT "importBatch_restored_encoded" CHECK(typeof("restored") = 'integer'),
	CONSTRAINT "importBatch_kept_encoded" CHECK(typeof("kept") = 'integer'),
	CONSTRAINT "importBatch_takenBackLate_encoded" CHECK(typeof("takenBackLate") = 'integer' AND "takenBackLate" IN (0, 1)),
	CONSTRAINT "importBatch_locale_encoded" CHECK("locale" IS NULL OR (typeof("locale") = 'text' AND "locale" IN ('en', 'es', 'es-MX', 'en-XA'))),
	CONSTRAINT "importBatch_catalogHash_encoded" CHECK("catalogHash" IS NULL OR typeof("catalogHash") = 'text'),
	CONSTRAINT "importBatch_takeBackId_together" CHECK(("takeBackId" IS NULL) = ("takenBackAt" IS NULL))
);

INSERT INTO "importBatch" (rowid, "id", "organizationId", "importId", "confirmedById", "confirmedByName", "confirmedAt", "created", "updated", "already", "notImported", "takeBackId", "takenBackById", "takenBackByName", "takenBackAt", "removed", "restored", "kept", "locale", "catalogHash")
SELECT savedRowid, "id", "organizationId", "importId", "confirmedById", "confirmedByName", "confirmedAt", "created", "updated", "already", "notImported", "takeBackId", "takenBackById", "takenBackByName", "takenBackAt", "removed", "restored", "kept", "locale", "catalogHash" FROM "importBatch_saved" ORDER BY savedRowid;

DROP TABLE "importBatch_saved";

CREATE INDEX `importBatch_takeBack` ON `importBatch` (`organizationId`,`takeBackId`);
CREATE INDEX `importBatch_import` ON `importBatch` (`organizationId`,`importId`,`confirmedAt`);

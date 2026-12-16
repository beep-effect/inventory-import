-- Rebuild the nineteen import tables with their named checks, on 0008's pattern. Every column and rowid is kept.
-- No table outside them refers to one ON DELETE CASCADE, and among them only NO ACTION references are made: each
-- resolves again when the rows are back in this batch, under defer_foreign_keys. No trigger is on these tables. Each
-- is saved by rowid, then dropped, a table before the tables it refers to (SQLite reads the parent of a row a drop
-- deletes), then built again with its named checks, the tables it refers to first, filled back by rowid and its
-- indexes made again. A stored row that breaks a new check stops the migration and changes nothing.
PRAGMA defer_foreign_keys = true;

CREATE TABLE "importBatchRow_saved" AS SELECT rowid AS savedRowid, "organizationId", "id", "importId", "confirmedById", "confirmedByName", "confirmedAt", "created", "updated", "already", "notImported", "takeBackId", "takeBackChange", "takenBackById", "takenBackByName", "takenBackAt", "removed", "restored", "kept" FROM "importBatchRow";

CREATE TABLE "importChangeRow_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "batch", "rowNumber", "part", "sku", "field", "how", "change", "decidedByName", "at" FROM "importChangeRow";

CREATE TABLE "importDraft_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "actorId", "actorName", "fileName", "headJson", "rowCount", "status", "importedBy", "importedAt", "revision", "needsAtStart", "choicesJson", "createdAt", "movesJson", "takenBackJson", "takenBackFrom", "saves", "draftUploadJson", "draftChange", "draftStanding" FROM "importDraft";

CREATE TABLE "importFileRow_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "fileName" FROM "importFileRow";

CREATE TABLE "importLineRow_saved" AS SELECT rowid AS savedRowid, "organizationId", "id", "actorId", "actorName", "action", "detail", "createdAt", "fact" FROM "importLineRow";

CREATE TABLE "importOutcomeRow_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "rowNumber", "part", "sku", "name", "outcome", "reason", "decidedBy", "reasonFormat" FROM "importOutcomeRow";

CREATE TABLE "importUpload_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "actorId", "actorName", "requestKey", "fileName", "headJson", "rowCount", "chunkCount", "createdAt" FROM "importUpload";

CREATE TABLE "importBatch_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "importId", "confirmedById", "confirmedByName", "confirmedAt", "created", "updated", "already", "notImported", "takeBackId", "takenBackById", "takenBackByName", "takenBackAt", "removed", "restored", "kept", "locale", "catalogHash" FROM "importBatch";

CREATE TABLE "importChunk_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "seq", "rowsJson" FROM "importChunk";

CREATE TABLE "importDecision_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "rowId", "decisionJson", "decidedById", "decidedByName", "updatedAt", "savedRevision", "lastSavedById", "lastSavedRevision", "draftHolds" FROM "importDecision";

CREATE TABLE "importDecisionHistory_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "position", "memberId", "changeNumber", "latestChange", "payload" FROM "importDecisionHistory";

CREATE TABLE "importDraftFact_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "kind", "stream", "seq", "position", "payload" FROM "importDraftFact";

CREATE TABLE "importDraftTakenBack_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "payload" FROM "importDraftTakenBack";

CREATE TABLE "importOutcome_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "rowNumber", "part", "sku", "name", "outcome", "reason", "decidedBy", "decidedByName", "reasonFormat" FROM "importOutcome";

CREATE TABLE "importSuggestion_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "importId", "kind", "rowId", "rowNumber", "field", "fromValue", "toValue", "columnIndex", "madeBy", "model", "confidence", "basis", "askedById", "createdAt", "basisFormat" FROM "importSuggestion";

CREATE TABLE "importUploadChunk_saved" AS SELECT rowid AS savedRowid, "organizationId", "uploadId", "seq", "rowCount", "rowsJson" FROM "importUploadChunk";

CREATE TABLE "importWriteList_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "writeId", "list", "seq", "piece" FROM "importWriteList";

CREATE TABLE "importChange_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "batchId", "rowNumber", "part", "sku", "field", "fromValue", "toValue", "source", "decidedBy", "decidedByName", "how", "basis", "confidence", "createdAt", "basisFormat" FROM "importChange";

CREATE TABLE "importReplaced_saved" AS SELECT rowid AS savedRowid, "organizationId", "importId", "batchId", "itemId", "sourceRow", "sourcePart", "name", "description", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive", "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "revision", "updatedById", "updatedBy", "updatedAt", "revisionAfter", "restored" FROM "importReplaced";

DROP TABLE "importReplaced";

DROP TABLE "importChange";

DROP TABLE "importWriteList";

DROP TABLE "importUploadChunk";

DROP TABLE "importSuggestion";

DROP TABLE "importOutcome";

DROP TABLE "importDraftTakenBack";

DROP TABLE "importDraftFact";

DROP TABLE "importDecisionHistory";

DROP TABLE "importDecision";

DROP TABLE "importChunk";

DROP TABLE "importBatch";

DROP TABLE "importUpload";

DROP TABLE "importOutcomeRow";

DROP TABLE "importLineRow";

DROP TABLE "importFileRow";

DROP TABLE "importDraft";

DROP TABLE "importChangeRow";

DROP TABLE "importBatchRow";

CREATE TABLE `importBatchRow` (
	`organizationId` text NOT NULL,
	`id` text NOT NULL,
	`importId` text NOT NULL,
	`confirmedById` text NOT NULL,
	`confirmedByName` text NOT NULL,
	`confirmedAt` text NOT NULL,
	`created` integer,
	`updated` integer,
	`already` integer,
	`notImported` integer,
	`takeBackId` text,
	`takeBackChange` integer,
	`takenBackById` text,
	`takenBackByName` text,
	`takenBackAt` text,
	`removed` integer,
	`restored` integer,
	`kept` integer,
	CONSTRAINT `importBatchRow_pk` PRIMARY KEY(`organizationId`, `id`),
	CONSTRAINT `fk_importBatchRow_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importBatchRow_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importBatchRow_id_encoded" CHECK(typeof("id") = 'text'),
	CONSTRAINT "importBatchRow_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "importBatchRow_confirmedById_encoded" CHECK(typeof("confirmedById") = 'text'),
	CONSTRAINT "importBatchRow_confirmedByName_encoded" CHECK(typeof("confirmedByName") = 'text'),
	CONSTRAINT "importBatchRow_confirmedAt_encoded" CHECK(typeof("confirmedAt") = 'text'),
	CONSTRAINT "importBatchRow_created_encoded" CHECK("created" IS NULL OR (typeof("created") = 'integer' AND "created" >= 0)),
	CONSTRAINT "importBatchRow_updated_encoded" CHECK("updated" IS NULL OR (typeof("updated") = 'integer' AND "updated" >= 0)),
	CONSTRAINT "importBatchRow_already_encoded" CHECK("already" IS NULL OR (typeof("already") = 'integer' AND "already" >= 0)),
	CONSTRAINT "importBatchRow_notImported_encoded" CHECK("notImported" IS NULL OR (typeof("notImported") = 'integer' AND "notImported" >= 0)),
	CONSTRAINT "importBatchRow_takeBackId_encoded" CHECK("takeBackId" IS NULL OR typeof("takeBackId") = 'text'),
	CONSTRAINT "importBatchRow_takeBackChange_encoded" CHECK("takeBackChange" IS NULL OR typeof("takeBackChange") = 'integer'),
	CONSTRAINT "importBatchRow_takenBackById_encoded" CHECK("takenBackById" IS NULL OR typeof("takenBackById") = 'text'),
	CONSTRAINT "importBatchRow_takenBackByName_encoded" CHECK("takenBackByName" IS NULL OR typeof("takenBackByName") = 'text'),
	CONSTRAINT "importBatchRow_takenBackAt_encoded" CHECK("takenBackAt" IS NULL OR typeof("takenBackAt") = 'text'),
	CONSTRAINT "importBatchRow_removed_encoded" CHECK("removed" IS NULL OR (typeof("removed") = 'integer' AND "removed" >= 0)),
	CONSTRAINT "importBatchRow_restored_encoded" CHECK("restored" IS NULL OR (typeof("restored") = 'integer' AND "restored" >= 0)),
	CONSTRAINT "importBatchRow_kept_encoded" CHECK("kept" IS NULL OR (typeof("kept") = 'integer' AND "kept" >= 0)),
	CONSTRAINT "importBatchRow_created_count" CHECK("created" >= 0),
	CONSTRAINT "importBatchRow_updated_count" CHECK("updated" >= 0),
	CONSTRAINT "importBatchRow_already_count" CHECK("already" >= 0),
	CONSTRAINT "importBatchRow_notImported_count" CHECK("notImported" >= 0),
	CONSTRAINT "importBatchRow_removed_count" CHECK("removed" >= 0),
	CONSTRAINT "importBatchRow_restored_count" CHECK("restored" >= 0),
	CONSTRAINT "importBatchRow_kept_count" CHECK("kept" >= 0),
	CONSTRAINT "importBatchRow_created_together" CHECK(("created" IS NULL) = ("updated" IS NULL) AND ("created" IS NULL) = ("already" IS NULL)
    AND ("created" IS NULL) = ("notImported" IS NULL)),
	CONSTRAINT "importBatchRow_takeBackId_together" CHECK(("takeBackId" IS NULL) = ("takenBackAt" IS NULL) AND ("takeBackId" IS NULL) = ("takeBackChange" IS NULL)),
	CONSTRAINT "importBatchRow_removed_together" CHECK(("removed" IS NULL) = ("restored" IS NULL) AND ("removed" IS NULL) = ("kept" IS NULL)
    AND ("takeBackId" IS NOT NULL OR "removed" IS NULL))
);

INSERT INTO "importBatchRow" (rowid, "organizationId", "id", "importId", "confirmedById", "confirmedByName", "confirmedAt", "created", "updated", "already", "notImported", "takeBackId", "takeBackChange", "takenBackById", "takenBackByName", "takenBackAt", "removed", "restored", "kept")
SELECT savedRowid, "organizationId", "id", "importId", "confirmedById", "confirmedByName", "confirmedAt", "created", "updated", "already", "notImported", "takeBackId", "takeBackChange", "takenBackById", "takenBackByName", "takenBackAt", "removed", "restored", "kept" FROM "importBatchRow_saved";

CREATE INDEX `importBatchRow_import` ON `importBatchRow` (`organizationId`,`importId`,`confirmedAt`);

DROP TABLE "importBatchRow_saved";

CREATE TABLE `importChangeRow` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`batch` text NOT NULL,
	`rowNumber` integer NOT NULL,
	`part` integer NOT NULL,
	`sku` text NOT NULL,
	`field` text NOT NULL,
	`how` text NOT NULL,
	`change` text NOT NULL,
	`decidedByName` text,
	`at` text NOT NULL,
	CONSTRAINT `importChangeRow_pk` PRIMARY KEY(`organizationId`, `batch`, `rowNumber`, `part`, `field`),
	CONSTRAINT `fk_importChangeRow_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importChangeRow_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importChangeRow_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "importChangeRow_batch_encoded" CHECK(typeof("batch") = 'text'),
	CONSTRAINT "importChangeRow_rowNumber_encoded" CHECK(typeof("rowNumber") = 'integer' AND "rowNumber" > 0),
	CONSTRAINT "importChangeRow_part_encoded" CHECK(typeof("part") = 'integer' AND "part" >= 0),
	CONSTRAINT "importChangeRow_sku_encoded" CHECK(typeof("sku") = 'text'),
	CONSTRAINT "importChangeRow_field_encoded" CHECK(typeof("field") = 'text' AND "field" IN ('sku', 'name', 'description', 'category', 'uom', 'unitCost', 'quantityOnHand', 'reorderPoint', 'isActive', 'lotTracked', 'tags', 'firstReceivedOn', 'discontinuedOn', 'dimensions', 'vendors')),
	CONSTRAINT "importChangeRow_how_encoded" CHECK(typeof("how") = 'text' AND "how" IN ('AppliedByRule', 'AcceptedProposal', 'Typed')),
	CONSTRAINT "importChangeRow_change_encoded" CHECK(typeof("change") = 'text'),
	CONSTRAINT "importChangeRow_decidedByName_encoded" CHECK("decidedByName" IS NULL OR typeof("decidedByName") = 'text'),
	CONSTRAINT "importChangeRow_at_encoded" CHECK(typeof("at") = 'text'),
	CONSTRAINT "importChangeRow_rowNumber_count" CHECK("rowNumber" >= 1),
	CONSTRAINT "importChangeRow_part_count" CHECK("part" >= 0)
);

INSERT INTO "importChangeRow" (rowid, "organizationId", "importId", "batch", "rowNumber", "part", "sku", "field", "how", "change", "decidedByName", "at")
SELECT savedRowid, "organizationId", "importId", "batch", "rowNumber", "part", "sku", "field", "how", "change", "decidedByName", "at" FROM "importChangeRow_saved";

CREATE INDEX `importChangeRow_import` ON `importChangeRow` (`organizationId`,`importId`,`how`);

DROP TABLE "importChangeRow_saved";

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
	`takenBackFrom` integer DEFAULT 0 NOT NULL,
	`saves` integer DEFAULT 0 NOT NULL,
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
	CONSTRAINT "importDraft_takenBackFrom_encoded" CHECK(typeof("takenBackFrom") = 'integer'),
	CONSTRAINT "importDraft_saves_encoded" CHECK(typeof("saves") = 'integer'),
	CONSTRAINT "importDraft_draftUploadJson_encoded" CHECK("draftUploadJson" IS NULL OR typeof("draftUploadJson") = 'text'),
	CONSTRAINT "importDraft_draftChange_encoded" CHECK(typeof("draftChange") = 'integer'),
	CONSTRAINT "importDraft_draftStanding_encoded" CHECK(typeof("draftStanding") = 'text' AND "draftStanding" IN ('Open', 'Imported', 'TakenBack', 'Removed')),
	CONSTRAINT "importDraft_status_known" CHECK("status" IN ('Open', 'Imported', 'TakenBack')),
	CONSTRAINT "importDraft_draftStanding_known" CHECK("draftStanding" IN ('Open', 'Imported', 'TakenBack', 'Removed'))
);

INSERT INTO "importDraft" (rowid, "id", "organizationId", "actorId", "actorName", "fileName", "headJson", "rowCount", "status", "importedBy", "importedAt", "revision", "needsAtStart", "choicesJson", "createdAt", "movesJson", "takenBackJson", "takenBackFrom", "saves", "draftUploadJson", "draftChange", "draftStanding")
SELECT savedRowid, "id", "organizationId", "actorId", "actorName", "fileName", "headJson", "rowCount", "status", "importedBy", "importedAt", "revision", "needsAtStart", "choicesJson", "createdAt", "movesJson", "takenBackJson", "takenBackFrom", "saves", "draftUploadJson", "draftChange", "draftStanding" FROM "importDraft_saved";

CREATE INDEX `importDraft_org` ON `importDraft` (`organizationId`,`status`,"createdAt" desc);

DROP TABLE "importDraft_saved";

CREATE TABLE `importFileRow` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`fileName` text NOT NULL,
	CONSTRAINT `importFileRow_pk` PRIMARY KEY(`organizationId`, `importId`),
	CONSTRAINT `fk_importFileRow_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importFileRow_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importFileRow_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "importFileRow_fileName_encoded" CHECK(typeof("fileName") = 'text')
);

INSERT INTO "importFileRow" (rowid, "organizationId", "importId", "fileName")
SELECT savedRowid, "organizationId", "importId", "fileName" FROM "importFileRow_saved";

DROP TABLE "importFileRow_saved";

CREATE TABLE `importLineRow` (
	`organizationId` text NOT NULL,
	`id` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`createdAt` text NOT NULL,
	`fact` text,
	CONSTRAINT `importLineRow_pk` PRIMARY KEY(`organizationId`, `id`),
	CONSTRAINT `fk_importLineRow_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importLineRow_organizationId_encoded" CHECK(typeof("organizationId") = 'text' AND "organizationId" <> ''),
	CONSTRAINT "importLineRow_id_encoded" CHECK(typeof("id") = 'text'),
	CONSTRAINT "importLineRow_actorId_encoded" CHECK(typeof("actorId") = 'text'),
	CONSTRAINT "importLineRow_actorName_encoded" CHECK(typeof("actorName") = 'text' AND "actorName" <> ''),
	CONSTRAINT "importLineRow_action_encoded" CHECK(typeof("action") = 'text' AND "action" IN ('ImportedItems', 'TookBackAnImport', 'Imported', 'TookBack')),
	CONSTRAINT "importLineRow_detail_encoded" CHECK(typeof("detail") = 'text'),
	CONSTRAINT "importLineRow_createdAt_encoded" CHECK(typeof("createdAt") = 'text'),
	CONSTRAINT "importLineRow_fact_encoded" CHECK("fact" IS NULL OR typeof("fact") = 'text')
);

INSERT INTO "importLineRow" (rowid, "organizationId", "id", "actorId", "actorName", "action", "detail", "createdAt", "fact")
SELECT savedRowid, "organizationId", "id", "actorId", "actorName", "action", "detail", "createdAt", "fact" FROM "importLineRow_saved";

CREATE INDEX `importLineRow_createdAt` ON `importLineRow` (`organizationId`,"createdAt" desc);

DROP TABLE "importLineRow_saved";

CREATE TABLE `importOutcomeRow` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`rowNumber` integer NOT NULL,
	`part` integer NOT NULL,
	`sku` text NOT NULL,
	`name` text NOT NULL,
	`outcome` text NOT NULL,
	`reason` text NOT NULL,
	`decidedBy` text NOT NULL,
	`reasonFormat` text,
	CONSTRAINT `importOutcomeRow_pk` PRIMARY KEY(`organizationId`, `importId`, `rowNumber`, `part`),
	CONSTRAINT `fk_importOutcomeRow_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importOutcomeRow_organizationId_encoded" CHECK(typeof("organizationId") = 'text' OR typeof("organizationId") = 'text'),
	CONSTRAINT "importOutcomeRow_importId_encoded" CHECK((typeof("importId") = 'text' AND "importId" <> '' AND length("importId") <= 64) OR (typeof("importId") = 'text' AND "importId" <> '' AND length("importId") <= 64)),
	CONSTRAINT "importOutcomeRow_rowNumber_encoded" CHECK((typeof("rowNumber") = 'integer' AND "rowNumber" >= 1) OR (typeof("rowNumber") = 'integer' AND "rowNumber" >= 1)),
	CONSTRAINT "importOutcomeRow_part_encoded" CHECK((typeof("part") = 'integer' AND "part" >= 0) OR (typeof("part") = 'integer' AND "part" >= 0)),
	CONSTRAINT "importOutcomeRow_sku_encoded" CHECK(typeof("sku") = 'text' OR typeof("sku") = 'text'),
	CONSTRAINT "importOutcomeRow_name_encoded" CHECK(typeof("name") = 'text' OR typeof("name") = 'text'),
	CONSTRAINT "importOutcomeRow_outcome_encoded" CHECK(typeof("outcome") = 'text' AND "outcome" IN ('Created', 'Updated', 'Already', 'NotImported', 'TakenBack')),
	CONSTRAINT "importOutcomeRow_reason_encoded" CHECK(typeof("reason") = 'text' OR typeof("reason") = 'text'),
	CONSTRAINT "importOutcomeRow_decidedBy_encoded" CHECK(typeof("decidedBy") = 'text' OR typeof("decidedBy") = 'text'),
	CONSTRAINT "importOutcomeRow_reasonFormat_encoded" CHECK("reasonFormat" IS NULL OR (typeof("reasonFormat") = 'text' AND "reasonFormat" IN ('Case'))),
	CONSTRAINT "importOutcomeRow_rowNumber_count" CHECK("rowNumber" >= 1),
	CONSTRAINT "importOutcomeRow_part_count" CHECK("part" >= 0),
	CONSTRAINT "importOutcomeRow_outcome_known" CHECK("outcome" IN ('Created', 'Updated', 'Already', 'NotImported', 'TakenBack'))
);

INSERT INTO "importOutcomeRow" (rowid, "organizationId", "importId", "rowNumber", "part", "sku", "name", "outcome", "reason", "decidedBy", "reasonFormat")
SELECT savedRowid, "organizationId", "importId", "rowNumber", "part", "sku", "name", "outcome", "reason", "decidedBy", "reasonFormat" FROM "importOutcomeRow_saved";

DROP TABLE "importOutcomeRow_saved";

CREATE TABLE `importUpload` (
	`id` text NOT NULL,
	`organizationId` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`requestKey` text NOT NULL,
	`fileName` text NOT NULL,
	`headJson` text NOT NULL,
	`rowCount` integer NOT NULL,
	`chunkCount` integer NOT NULL,
	`createdAt` text NOT NULL,
	CONSTRAINT `importUpload_pk` PRIMARY KEY(`organizationId`, `id`),
	CONSTRAINT `fk_importUpload_organizationId_actorId_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`actorId`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_importUpload_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT `importUpload_organizationId_actorId_requestKey_unique` UNIQUE(`organizationId`,`actorId`,`requestKey`),
	CONSTRAINT "importUpload_id_encoded" CHECK(typeof("id") = 'text'),
	CONSTRAINT "importUpload_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importUpload_actorId_encoded" CHECK(typeof("actorId") = 'text'),
	CONSTRAINT "importUpload_actorName_encoded" CHECK(typeof("actorName") = 'text'),
	CONSTRAINT "importUpload_requestKey_encoded" CHECK(typeof("requestKey") = 'text'),
	CONSTRAINT "importUpload_fileName_encoded" CHECK(typeof("fileName") = 'text'),
	CONSTRAINT "importUpload_headJson_encoded" CHECK(typeof("headJson") = 'text'),
	CONSTRAINT "importUpload_rowCount_encoded" CHECK(typeof("rowCount") = 'integer'),
	CONSTRAINT "importUpload_chunkCount_encoded" CHECK(typeof("chunkCount") = 'integer'),
	CONSTRAINT "importUpload_createdAt_encoded" CHECK(typeof("createdAt") = 'text')
);

INSERT INTO "importUpload" (rowid, "id", "organizationId", "actorId", "actorName", "requestKey", "fileName", "headJson", "rowCount", "chunkCount", "createdAt")
SELECT savedRowid, "id", "organizationId", "actorId", "actorName", "requestKey", "fileName", "headJson", "rowCount", "chunkCount", "createdAt" FROM "importUpload_saved";

CREATE INDEX `importUpload_org` ON `importUpload` (`organizationId`,`createdAt`);

DROP TABLE "importUpload_saved";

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
	CONSTRAINT "importBatch_locale_encoded" CHECK("locale" IS NULL OR (typeof("locale") = 'text' AND "locale" IN ('en', 'es', 'es-MX', 'en-XA'))),
	CONSTRAINT "importBatch_catalogHash_encoded" CHECK("catalogHash" IS NULL OR typeof("catalogHash") = 'text'),
	CONSTRAINT "importBatch_takeBackId_together" CHECK(("takeBackId" IS NULL) = ("takenBackAt" IS NULL))
);

INSERT INTO "importBatch" (rowid, "id", "organizationId", "importId", "confirmedById", "confirmedByName", "confirmedAt", "created", "updated", "already", "notImported", "takeBackId", "takenBackById", "takenBackByName", "takenBackAt", "removed", "restored", "kept", "locale", "catalogHash")
SELECT savedRowid, "id", "organizationId", "importId", "confirmedById", "confirmedByName", "confirmedAt", "created", "updated", "already", "notImported", "takeBackId", "takenBackById", "takenBackByName", "takenBackAt", "removed", "restored", "kept", "locale", "catalogHash" FROM "importBatch_saved";

CREATE INDEX `importBatch_takeBack` ON `importBatch` (`organizationId`,`takeBackId`);

CREATE INDEX `importBatch_import` ON `importBatch` (`organizationId`,`importId`,`confirmedAt`);

DROP TABLE "importBatch_saved";

CREATE TABLE `importChunk` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`seq` integer NOT NULL,
	`rowsJson` text NOT NULL,
	CONSTRAINT `importChunk_pk` PRIMARY KEY(`organizationId`, `importId`, `seq`),
	CONSTRAINT `fk_importChunk_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT `fk_importChunk_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importChunk_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importChunk_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "importChunk_seq_encoded" CHECK(typeof("seq") = 'integer'),
	CONSTRAINT "importChunk_rowsJson_encoded" CHECK(typeof("rowsJson") = 'text')
);

INSERT INTO "importChunk" (rowid, "organizationId", "importId", "seq", "rowsJson")
SELECT savedRowid, "organizationId", "importId", "seq", "rowsJson" FROM "importChunk_saved";

DROP TABLE "importChunk_saved";

CREATE TABLE `importDecision` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`rowId` text NOT NULL,
	`decisionJson` text NOT NULL,
	`decidedById` text NOT NULL,
	`decidedByName` text NOT NULL,
	`updatedAt` text NOT NULL,
	`savedRevision` integer DEFAULT 0 NOT NULL,
	`lastSavedById` text,
	`lastSavedRevision` integer DEFAULT 0 NOT NULL,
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
	CONSTRAINT "importDecision_savedRevision_encoded" CHECK(typeof("savedRevision") = 'integer'),
	CONSTRAINT "importDecision_lastSavedById_encoded" CHECK("lastSavedById" IS NULL OR typeof("lastSavedById") = 'text'),
	CONSTRAINT "importDecision_lastSavedRevision_encoded" CHECK(typeof("lastSavedRevision") = 'integer'),
	CONSTRAINT "importDecision_draftHolds_encoded" CHECK("draftHolds" IS NULL OR typeof("draftHolds") = 'integer')
);

INSERT INTO "importDecision" (rowid, "organizationId", "importId", "rowId", "decisionJson", "decidedById", "decidedByName", "updatedAt", "savedRevision", "lastSavedById", "lastSavedRevision", "draftHolds")
SELECT savedRowid, "organizationId", "importId", "rowId", "decisionJson", "decidedById", "decidedByName", "updatedAt", "savedRevision", "lastSavedById", "lastSavedRevision", "draftHolds" FROM "importDecision_saved";

DROP TABLE "importDecision_saved";

CREATE TABLE `importDecisionHistory` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`position` integer NOT NULL,
	`memberId` text NOT NULL,
	`changeNumber` integer NOT NULL,
	`latestChange` integer NOT NULL,
	`payload` text NOT NULL,
	CONSTRAINT `importDecisionHistory_pk` PRIMARY KEY(`organizationId`, `importId`, `position`),
	CONSTRAINT `fk_importDecisionHistory_organizationId_memberId_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`memberId`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_importDecisionHistory_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT "importDecisionHistory_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importDecisionHistory_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "importDecisionHistory_position_encoded" CHECK(typeof("position") = 'integer'),
	CONSTRAINT "importDecisionHistory_memberId_encoded" CHECK(typeof("memberId") = 'text'),
	CONSTRAINT "importDecisionHistory_changeNumber_encoded" CHECK(typeof("changeNumber") = 'integer'),
	CONSTRAINT "importDecisionHistory_latestChange_encoded" CHECK(typeof("latestChange") = 'integer'),
	CONSTRAINT "importDecisionHistory_payload_encoded" CHECK(typeof("payload") = 'text')
);

INSERT INTO "importDecisionHistory" (rowid, "organizationId", "importId", "position", "memberId", "changeNumber", "latestChange", "payload")
SELECT savedRowid, "organizationId", "importId", "position", "memberId", "changeNumber", "latestChange", "payload" FROM "importDecisionHistory_saved";

CREATE INDEX `importDecisionHistory_undo` ON `importDecisionHistory` (`organizationId`,`importId`,`memberId`,`changeNumber`,`position`);

CREATE INDEX `importDecisionHistory_steps` ON `importDecisionHistory` (`organizationId`,`importId`,`memberId`,"latestChange" desc,`position`);

DROP TABLE "importDecisionHistory_saved";

CREATE TABLE `importDraftFact` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`kind` text NOT NULL,
	`stream` text NOT NULL,
	`seq` integer NOT NULL,
	`position` integer NOT NULL,
	`payload` text NOT NULL,
	CONSTRAINT `importDraftFact_pk` PRIMARY KEY(`organizationId`, `importId`, `kind`, `stream`, `seq`, `position`),
	CONSTRAINT `fk_importDraftFact_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT "importDraftFact_organizationId_encoded" CHECK(typeof("organizationId") = 'text' OR typeof("organizationId") = 'text'),
	CONSTRAINT "importDraftFact_importId_encoded" CHECK(typeof("importId") = 'text' OR typeof("importId") = 'text'),
	CONSTRAINT "importDraftFact_kind_encoded" CHECK(typeof("kind") = 'text' AND "kind" IN ('Fact', 'Act')),
	CONSTRAINT "importDraftFact_stream_encoded" CHECK(typeof("stream") = 'text' OR typeof("stream") = 'text'),
	CONSTRAINT "importDraftFact_seq_encoded" CHECK(typeof("seq") = 'integer' OR typeof("seq") = 'integer'),
	CONSTRAINT "importDraftFact_position_encoded" CHECK(typeof("position") = 'integer' OR typeof("position") = 'integer'),
	CONSTRAINT "importDraftFact_payload_encoded" CHECK(typeof("payload") = 'text' OR typeof("payload") = 'text'),
	CONSTRAINT "importDraftFact_kind_known" CHECK("kind" IN ('Fact', 'Act'))
);

INSERT INTO "importDraftFact" (rowid, "organizationId", "importId", "kind", "stream", "seq", "position", "payload")
SELECT savedRowid, "organizationId", "importId", "kind", "stream", "seq", "position", "payload" FROM "importDraftFact_saved";

DROP TABLE "importDraftFact_saved";

CREATE TABLE `importDraftTakenBack` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`payload` text NOT NULL,
	CONSTRAINT `importDraftTakenBack_pk` PRIMARY KEY(`organizationId`, `importId`, `payload`),
	CONSTRAINT `fk_importDraftTakenBack_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT "importDraftTakenBack_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importDraftTakenBack_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "importDraftTakenBack_payload_encoded" CHECK(typeof("payload") = 'text')
);

INSERT INTO "importDraftTakenBack" (rowid, "organizationId", "importId", "payload")
SELECT savedRowid, "organizationId", "importId", "payload" FROM "importDraftTakenBack_saved";

DROP TABLE "importDraftTakenBack_saved";

CREATE TABLE `importOutcome` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`rowNumber` integer NOT NULL,
	`part` integer DEFAULT 0 NOT NULL,
	`sku` text NOT NULL,
	`name` text NOT NULL,
	`outcome` text NOT NULL,
	`reason` text NOT NULL,
	`decidedBy` text,
	`decidedByName` text,
	`reasonFormat` text,
	CONSTRAINT `importOutcome_pk` PRIMARY KEY(`organizationId`, `importId`, `rowNumber`, `part`),
	CONSTRAINT `fk_importOutcome_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT `fk_importOutcome_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importOutcome_organizationId_encoded" CHECK(typeof("organizationId") = 'text' OR typeof("organizationId") = 'text'),
	CONSTRAINT "importOutcome_importId_encoded" CHECK(typeof("importId") = 'text' OR typeof("importId") = 'text'),
	CONSTRAINT "importOutcome_rowNumber_encoded" CHECK((typeof("rowNumber") = 'integer' AND "rowNumber" >= 1 AND "rowNumber" <= 9999999) OR (typeof("rowNumber") = 'integer' AND "rowNumber" >= 1 AND "rowNumber" <= 9999999)),
	CONSTRAINT "importOutcome_part_encoded" CHECK((typeof("part") = 'integer' AND "part" IN (0)) OR (typeof("part") = 'integer' AND "part" >= 0 AND "part" <= 9999) OR (typeof("part") = 'integer' AND "part" >= 0 AND "part" <= 9999)),
	CONSTRAINT "importOutcome_sku_encoded" CHECK(typeof("sku") = 'text' OR typeof("sku") = 'text'),
	CONSTRAINT "importOutcome_name_encoded" CHECK(typeof("name") = 'text' OR typeof("name") = 'text'),
	CONSTRAINT "importOutcome_outcome_encoded" CHECK(typeof("outcome") = 'text' AND "outcome" IN ('Created', 'Updated', 'Already', 'NotImported', 'TakenBack')),
	CONSTRAINT "importOutcome_reason_encoded" CHECK(typeof("reason") = 'text' OR typeof("reason") = 'text'),
	CONSTRAINT "importOutcome_decidedBy_encoded" CHECK("decidedBy" IS NULL OR (typeof("decidedBy") = 'text' AND "decidedBy" IN ('Person', 'Nobody'))),
	CONSTRAINT "importOutcome_decidedByName_encoded" CHECK("decidedByName" IS NULL OR typeof("decidedByName") = 'text' OR typeof("decidedByName") = 'text'),
	CONSTRAINT "importOutcome_reasonFormat_encoded" CHECK("reasonFormat" IS NULL OR (typeof("reasonFormat") = 'text' AND "reasonFormat" IN ('Case'))),
	CONSTRAINT "importOutcome_outcome_known" CHECK("outcome" IN ('Created', 'Updated', 'Already', 'NotImported', 'TakenBack')),
	CONSTRAINT "importOutcome_decidedBy_known" CHECK("decidedBy" IN ('Person', 'Nobody'))
);

INSERT INTO "importOutcome" (rowid, "organizationId", "importId", "rowNumber", "part", "sku", "name", "outcome", "reason", "decidedBy", "decidedByName", "reasonFormat")
SELECT savedRowid, "organizationId", "importId", "rowNumber", "part", "sku", "name", "outcome", "reason", "decidedBy", "decidedByName", "reasonFormat" FROM "importOutcome_saved";

DROP TABLE "importOutcome_saved";

CREATE TABLE `importSuggestion` (
	`id` text NOT NULL,
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`kind` text NOT NULL,
	`rowId` text NOT NULL,
	`rowNumber` integer,
	`field` text NOT NULL,
	`fromValue` text NOT NULL,
	`toValue` text NOT NULL,
	`columnIndex` integer,
	`madeBy` text NOT NULL,
	`model` text,
	`confidence` text NOT NULL,
	`basis` text NOT NULL,
	`askedById` text NOT NULL,
	`createdAt` text NOT NULL,
	`basisFormat` text,
	CONSTRAINT `importSuggestion_pk` PRIMARY KEY(`organizationId`, `id`),
	CONSTRAINT `fk_importSuggestion_organizationId_askedById_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`askedById`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_importSuggestion_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT `fk_importSuggestion_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT `importSuggestion_organizationId_importId_rowId_field_unique` UNIQUE(`organizationId`,`importId`,`rowId`,`field`),
	CONSTRAINT "importSuggestion_id_encoded" CHECK(typeof("id") = 'text' OR typeof("id") = 'text'),
	CONSTRAINT "importSuggestion_organizationId_encoded" CHECK(typeof("organizationId") = 'text' OR typeof("organizationId") = 'text'),
	CONSTRAINT "importSuggestion_importId_encoded" CHECK(typeof("importId") = 'text' OR typeof("importId") = 'text'),
	CONSTRAINT "importSuggestion_kind_encoded" CHECK(typeof("kind") = 'text' AND "kind" IN ('Name', 'Category', 'Column')),
	CONSTRAINT "importSuggestion_rowId_encoded" CHECK(typeof("rowId") = 'text' OR typeof("rowId") = 'text'),
	CONSTRAINT "importSuggestion_rowNumber_encoded" CHECK("rowNumber" IS NULL OR typeof("rowNumber") = 'integer' OR typeof("rowNumber") = 'integer'),
	CONSTRAINT "importSuggestion_field_encoded" CHECK(typeof("field") = 'text' AND "field" IN ('sku', 'name', 'description', 'category', 'uom', 'unitCost', 'quantityOnHand', 'reorderPoint', 'isActive', 'lotTracked', 'tags', 'firstReceivedOn', 'discontinuedOn', 'dimensions', 'vendors')),
	CONSTRAINT "importSuggestion_fromValue_encoded" CHECK(typeof("fromValue") = 'text' OR typeof("fromValue") = 'text'),
	CONSTRAINT "importSuggestion_toValue_encoded" CHECK(typeof("toValue") = 'text' OR typeof("toValue") = 'text'),
	CONSTRAINT "importSuggestion_columnIndex_encoded" CHECK("columnIndex" IS NULL OR typeof("columnIndex") = 'integer' OR typeof("columnIndex") = 'integer'),
	CONSTRAINT "importSuggestion_madeBy_encoded" CHECK(typeof("madeBy") = 'text' AND "madeBy" IN ('Model', 'Rule')),
	CONSTRAINT "importSuggestion_model_encoded" CHECK("model" IS NULL OR typeof("model") = 'text' OR typeof("model") = 'text'),
	CONSTRAINT "importSuggestion_confidence_encoded" CHECK(typeof("confidence") = 'text' AND "confidence" IN ('Medium', 'Low')),
	CONSTRAINT "importSuggestion_basis_encoded" CHECK(typeof("basis") = 'text' OR typeof("basis") = 'text'),
	CONSTRAINT "importSuggestion_askedById_encoded" CHECK(typeof("askedById") = 'text' OR typeof("askedById") = 'text'),
	CONSTRAINT "importSuggestion_createdAt_encoded" CHECK(typeof("createdAt") = 'text' OR typeof("createdAt") = 'text'),
	CONSTRAINT "importSuggestion_basisFormat_encoded" CHECK("basisFormat" IS NULL OR (typeof("basisFormat") = 'text' AND "basisFormat" IN ('Case'))),
	CONSTRAINT "importSuggestion_kind_known" CHECK("kind" IN ('Name', 'Category', 'Column')),
	CONSTRAINT "importSuggestion_madeBy_known" CHECK("madeBy" IN ('Model', 'Rule')),
	CONSTRAINT "importSuggestion_confidence_known" CHECK("confidence" IN ('Medium', 'Low'))
);

INSERT INTO "importSuggestion" (rowid, "id", "organizationId", "importId", "kind", "rowId", "rowNumber", "field", "fromValue", "toValue", "columnIndex", "madeBy", "model", "confidence", "basis", "askedById", "createdAt", "basisFormat")
SELECT savedRowid, "id", "organizationId", "importId", "kind", "rowId", "rowNumber", "field", "fromValue", "toValue", "columnIndex", "madeBy", "model", "confidence", "basis", "askedById", "createdAt", "basisFormat" FROM "importSuggestion_saved";

DROP TABLE "importSuggestion_saved";

CREATE TABLE `importUploadChunk` (
	`organizationId` text NOT NULL,
	`uploadId` text NOT NULL,
	`seq` integer NOT NULL,
	`rowCount` integer NOT NULL,
	`rowsJson` text NOT NULL,
	CONSTRAINT `importUploadChunk_pk` PRIMARY KEY(`organizationId`, `uploadId`, `seq`),
	CONSTRAINT `fk_importUploadChunk_organizationId_uploadId_importUpload_organizationId_id_fk` FOREIGN KEY (`organizationId`,`uploadId`) REFERENCES `importUpload`(`organizationId`,`id`),
	CONSTRAINT `fk_importUploadChunk_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importUploadChunk_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importUploadChunk_uploadId_encoded" CHECK(typeof("uploadId") = 'text'),
	CONSTRAINT "importUploadChunk_seq_encoded" CHECK(typeof("seq") = 'integer'),
	CONSTRAINT "importUploadChunk_rowCount_encoded" CHECK(typeof("rowCount") = 'integer' AND "rowCount" >= 0),
	CONSTRAINT "importUploadChunk_rowsJson_encoded" CHECK(typeof("rowsJson") = 'text')
);

INSERT INTO "importUploadChunk" (rowid, "organizationId", "uploadId", "seq", "rowCount", "rowsJson")
SELECT savedRowid, "organizationId", "uploadId", "seq", "rowCount", "rowsJson" FROM "importUploadChunk_saved";

DROP TABLE "importUploadChunk_saved";

CREATE TABLE `importWriteList` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`writeId` text NOT NULL,
	`list` text NOT NULL,
	`seq` integer NOT NULL,
	`piece` text NOT NULL,
	CONSTRAINT `importWriteList_pk` PRIMARY KEY(`organizationId`, `writeId`, `list`, `seq`),
	CONSTRAINT `fk_importWriteList_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT `fk_importWriteList_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importWriteList_organizationId_encoded" CHECK(typeof("organizationId") = 'text' OR typeof("organizationId") = 'text' OR typeof("organizationId") = 'text' OR typeof("organizationId") = 'text' OR typeof("organizationId") = 'text' OR typeof("organizationId") = 'text'),
	CONSTRAINT "importWriteList_importId_encoded" CHECK(typeof("importId") = 'text' OR typeof("importId") = 'text' OR typeof("importId") = 'text' OR typeof("importId") = 'text' OR typeof("importId") = 'text' OR typeof("importId") = 'text'),
	CONSTRAINT "importWriteList_writeId_encoded" CHECK(typeof("writeId") = 'text' OR typeof("writeId") = 'text' OR typeof("writeId") = 'text' OR typeof("writeId") = 'text' OR typeof("writeId") = 'text' OR typeof("writeId") = 'text'),
	CONSTRAINT "importWriteList_list_encoded" CHECK(typeof("list") = 'text' AND "list" IN ('Sets', 'Clears', 'Keys', 'Items', 'Created', 'Suggestions')),
	CONSTRAINT "importWriteList_seq_encoded" CHECK(typeof("seq") = 'integer' OR typeof("seq") = 'integer' OR typeof("seq") = 'integer' OR typeof("seq") = 'integer' OR typeof("seq") = 'integer' OR typeof("seq") = 'integer'),
	CONSTRAINT "importWriteList_piece_encoded" CHECK(typeof("piece") = 'text' OR typeof("piece") = 'text' OR typeof("piece") = 'text' OR typeof("piece") = 'text' OR typeof("piece") = 'text' OR typeof("piece") = 'text'),
	CONSTRAINT "importWriteList_list_known" CHECK("list" IN ('Sets', 'Clears', 'Keys', 'Items', 'Created', 'Suggestions'))
);

INSERT INTO "importWriteList" (rowid, "organizationId", "importId", "writeId", "list", "seq", "piece")
SELECT savedRowid, "organizationId", "importId", "writeId", "list", "seq", "piece" FROM "importWriteList_saved";

DROP TABLE "importWriteList_saved";

CREATE TABLE `importChange` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`batchId` text NOT NULL,
	`rowNumber` integer NOT NULL,
	`part` integer DEFAULT 0 NOT NULL,
	`sku` text NOT NULL,
	`field` text NOT NULL,
	`fromValue` text NOT NULL,
	`toValue` text NOT NULL,
	`source` text NOT NULL,
	`decidedBy` text NOT NULL,
	`decidedByName` text,
	`how` text NOT NULL,
	`basis` text,
	`confidence` text,
	`createdAt` text NOT NULL,
	`basisFormat` text,
	CONSTRAINT `importChange_pk` PRIMARY KEY(`organizationId`, `batchId`, `rowNumber`, `part`, `field`),
	CONSTRAINT `fk_importChange_organizationId_batchId_importBatch_organizationId_id_fk` FOREIGN KEY (`organizationId`,`batchId`) REFERENCES `importBatch`(`organizationId`,`id`),
	CONSTRAINT `fk_importChange_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT `fk_importChange_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importChange_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importChange_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "importChange_batchId_encoded" CHECK(typeof("batchId") = 'text'),
	CONSTRAINT "importChange_rowNumber_encoded" CHECK(typeof("rowNumber") = 'integer'),
	CONSTRAINT "importChange_part_encoded" CHECK(typeof("part") = 'integer'),
	CONSTRAINT "importChange_sku_encoded" CHECK(typeof("sku") = 'text'),
	CONSTRAINT "importChange_field_encoded" CHECK(typeof("field") = 'text' AND "field" IN ('sku', 'name', 'description', 'category', 'uom', 'unitCost', 'quantityOnHand', 'reorderPoint', 'isActive', 'lotTracked', 'tags', 'firstReceivedOn', 'discontinuedOn', 'dimensions', 'vendors')),
	CONSTRAINT "importChange_fromValue_encoded" CHECK(typeof("fromValue") = 'text'),
	CONSTRAINT "importChange_toValue_encoded" CHECK(typeof("toValue") = 'text'),
	CONSTRAINT "importChange_source_encoded" CHECK(typeof("source") = 'text' AND "source" IN ('Rule', 'Model', 'Person')),
	CONSTRAINT "importChange_decidedBy_encoded" CHECK(typeof("decidedBy") = 'text' AND "decidedBy" IN ('Person', 'Rule')),
	CONSTRAINT "importChange_decidedByName_encoded" CHECK("decidedByName" IS NULL OR typeof("decidedByName") = 'text'),
	CONSTRAINT "importChange_how_encoded" CHECK(typeof("how") = 'text' AND "how" IN ('AppliedByRule', 'AcceptedProposal', 'Typed', 'applied by a rule', 'accepted a proposal', 'typed or chose a value')),
	CONSTRAINT "importChange_basis_encoded" CHECK("basis" IS NULL OR typeof("basis") = 'text'),
	CONSTRAINT "importChange_confidence_encoded" CHECK("confidence" IS NULL OR (typeof("confidence") = 'text' AND "confidence" IN ('High', 'Medium', 'Low'))),
	CONSTRAINT "importChange_createdAt_encoded" CHECK(typeof("createdAt") = 'text'),
	CONSTRAINT "importChange_basisFormat_encoded" CHECK("basisFormat" IS NULL OR (typeof("basisFormat") = 'text' AND "basisFormat" IN ('Case'))),
	CONSTRAINT "importChange_source_known" CHECK("source" IN ('Rule', 'Model', 'Person')),
	CONSTRAINT "importChange_decidedBy_known" CHECK("decidedBy" IN ('Person', 'Rule')),
	CONSTRAINT "importChange_confidence_known" CHECK("confidence" IN ('High', 'Medium', 'Low'))
);

INSERT INTO "importChange" (rowid, "organizationId", "importId", "batchId", "rowNumber", "part", "sku", "field", "fromValue", "toValue", "source", "decidedBy", "decidedByName", "how", "basis", "confidence", "createdAt", "basisFormat")
SELECT savedRowid, "organizationId", "importId", "batchId", "rowNumber", "part", "sku", "field", "fromValue", "toValue", "source", "decidedBy", "decidedByName", "how", "basis", "confidence", "createdAt", "basisFormat" FROM "importChange_saved";

CREATE INDEX `importChange_import` ON `importChange` (`organizationId`,`importId`);

CREATE INDEX `importChange_org` ON `importChange` (`organizationId`,"createdAt" desc);

DROP TABLE "importChange_saved";

CREATE TABLE `importReplaced` (
	`organizationId` text NOT NULL,
	`importId` text NOT NULL,
	`batchId` text NOT NULL,
	`itemId` text NOT NULL,
	`sourceRow` integer NOT NULL,
	`sourcePart` integer DEFAULT 0 NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`category` text NOT NULL,
	`uom` text NOT NULL,
	`unitCost` text NOT NULL,
	`quantityOnHand` integer NOT NULL,
	`reorderPoint` integer,
	`isActive` integer NOT NULL,
	`lotTracked` integer NOT NULL,
	`tags` text NOT NULL,
	`firstReceivedOn` text,
	`discontinuedOn` text,
	`dimensions` text,
	`vendors` text NOT NULL,
	`revision` integer NOT NULL,
	`updatedById` text,
	`updatedBy` text,
	`updatedAt` text,
	`revisionAfter` integer NOT NULL,
	`restored` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `importReplaced_pk` PRIMARY KEY(`organizationId`, `batchId`, `itemId`),
	CONSTRAINT `fk_importReplaced_organizationId_itemId_item_organizationId_id_fk` FOREIGN KEY (`organizationId`,`itemId`) REFERENCES `item`(`organizationId`,`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_importReplaced_organizationId_updatedById_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`updatedById`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT `fk_importReplaced_organizationId_batchId_importBatch_organizationId_id_fk` FOREIGN KEY (`organizationId`,`batchId`) REFERENCES `importBatch`(`organizationId`,`id`),
	CONSTRAINT `fk_importReplaced_organizationId_importId_importDraft_organizationId_id_fk` FOREIGN KEY (`organizationId`,`importId`) REFERENCES `importDraft`(`organizationId`,`id`),
	CONSTRAINT `fk_importReplaced_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importReplaced_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "importReplaced_importId_encoded" CHECK(typeof("importId") = 'text'),
	CONSTRAINT "importReplaced_batchId_encoded" CHECK(typeof("batchId") = 'text'),
	CONSTRAINT "importReplaced_itemId_encoded" CHECK(typeof("itemId") = 'text'),
	CONSTRAINT "importReplaced_sourceRow_encoded" CHECK(typeof("sourceRow") = 'integer'),
	CONSTRAINT "importReplaced_sourcePart_encoded" CHECK(typeof("sourcePart") = 'integer'),
	CONSTRAINT "importReplaced_name_encoded" CHECK(typeof("name") = 'text' AND "name" <> '' AND length("name") <= 120),
	CONSTRAINT "importReplaced_description_encoded" CHECK("description" IS NULL OR typeof("description") = 'text'),
	CONSTRAINT "importReplaced_category_encoded" CHECK(typeof("category") = 'text' AND "category" IN ('RawMaterials', 'Components', 'FinishedGoods', 'Packaging', 'Supplies')),
	CONSTRAINT "importReplaced_uom_encoded" CHECK(typeof("uom") = 'text' AND "uom" IN ('EA', 'BX', 'KG', 'M', 'L')),
	CONSTRAINT "importReplaced_unitCost_encoded" CHECK(typeof("unitCost") = 'text'),
	CONSTRAINT "importReplaced_quantityOnHand_encoded" CHECK(typeof("quantityOnHand") = 'integer' AND "quantityOnHand" >= 0 AND "quantityOnHand" <= 999999999999),
	CONSTRAINT "importReplaced_reorderPoint_encoded" CHECK("reorderPoint" IS NULL OR (typeof("reorderPoint") = 'integer' AND "reorderPoint" >= 0 AND "reorderPoint" <= 999999999999)),
	CONSTRAINT "importReplaced_isActive_encoded" CHECK(typeof("isActive") = 'integer' AND "isActive" IN (0, 1)),
	CONSTRAINT "importReplaced_lotTracked_encoded" CHECK(typeof("lotTracked") = 'integer' AND "lotTracked" IN (0, 1)),
	CONSTRAINT "importReplaced_tags_encoded" CHECK(typeof("tags") = 'text'),
	CONSTRAINT "importReplaced_firstReceivedOn_encoded" CHECK("firstReceivedOn" IS NULL OR typeof("firstReceivedOn") = 'text'),
	CONSTRAINT "importReplaced_discontinuedOn_encoded" CHECK("discontinuedOn" IS NULL OR typeof("discontinuedOn") = 'text'),
	CONSTRAINT "importReplaced_dimensions_encoded" CHECK("dimensions" IS NULL OR typeof("dimensions") = 'text'),
	CONSTRAINT "importReplaced_vendors_encoded" CHECK(typeof("vendors") = 'text'),
	CONSTRAINT "importReplaced_revision_encoded" CHECK(typeof("revision") = 'integer'),
	CONSTRAINT "importReplaced_updatedById_encoded" CHECK("updatedById" IS NULL OR typeof("updatedById") = 'text'),
	CONSTRAINT "importReplaced_updatedBy_encoded" CHECK("updatedBy" IS NULL OR typeof("updatedBy") = 'text'),
	CONSTRAINT "importReplaced_updatedAt_encoded" CHECK("updatedAt" IS NULL OR typeof("updatedAt") = 'text'),
	CONSTRAINT "importReplaced_revisionAfter_encoded" CHECK(typeof("revisionAfter") = 'integer'),
	CONSTRAINT "importReplaced_restored_encoded" CHECK(typeof("restored") = 'integer' AND "restored" IN (0, 1)),
	CONSTRAINT "importReplaced_unitCost_decimal" CHECK(typeof("unitCost") = 'text' AND "unitCost" NOT GLOB '*[^0-9.]*' AND (
    (instr("unitCost", '.') = 0 AND length("unitCost") BETWEEN 1 AND 12)
    OR (instr("unitCost", '.') BETWEEN 2 AND 13 AND instr(substr("unitCost", instr("unitCost", '.') + 1), '.') = 0
      AND length("unitCost") - instr("unitCost", '.') BETWEEN 1 AND 4))),
	CONSTRAINT "importReplaced_restored_bit" CHECK("restored" IN (0, 1))
);

INSERT INTO "importReplaced" (rowid, "organizationId", "importId", "batchId", "itemId", "sourceRow", "sourcePart", "name", "description", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive", "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "revision", "updatedById", "updatedBy", "updatedAt", "revisionAfter", "restored")
SELECT savedRowid, "organizationId", "importId", "batchId", "itemId", "sourceRow", "sourcePart", "name", "description", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive", "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "revision", "updatedById", "updatedBy", "updatedAt", "revisionAfter", "restored" FROM "importReplaced_saved";

CREATE INDEX `importReplaced_item` ON `importReplaced` (`organizationId`,`itemId`);

CREATE INDEX `importReplaced_import` ON `importReplaced` (`organizationId`,`importId`);

DROP TABLE "importReplaced_saved";

-- Add nullable operator columns to importBatchRow (confirmedOperator, takenBackOperator) and importLineRow
-- (operator), with no backfill. Rebuilt as drizzle-kit writes it; no table refers to importBatchRow or importLineRow,
-- no trigger is on either, and their foreign keys to organization resolve in this batch under defer_foreign_keys.
PRAGMA defer_foreign_keys = true;--> statement-breakpoint
CREATE TABLE `__new_importBatchRow` (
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
	`confirmedOperator` text,
	`takenBackOperator` text,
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
	CONSTRAINT "importBatchRow_confirmedOperator_encoded" CHECK("confirmedOperator" IS NULL OR (typeof("confirmedOperator") = 'text' AND "confirmedOperator" <> '' AND length("confirmedOperator") <= 200)),
	CONSTRAINT "importBatchRow_takenBackOperator_encoded" CHECK("takenBackOperator" IS NULL OR (typeof("takenBackOperator") = 'text' AND "takenBackOperator" <> '' AND length("takenBackOperator") <= 200)),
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
--> statement-breakpoint
INSERT INTO `__new_importBatchRow`(`organizationId`, `id`, `importId`, `confirmedById`, `confirmedByName`, `confirmedAt`, `created`, `updated`, `already`, `notImported`, `takeBackId`, `takeBackChange`, `takenBackById`, `takenBackByName`, `takenBackAt`, `removed`, `restored`, `kept`) SELECT `organizationId`, `id`, `importId`, `confirmedById`, `confirmedByName`, `confirmedAt`, `created`, `updated`, `already`, `notImported`, `takeBackId`, `takeBackChange`, `takenBackById`, `takenBackByName`, `takenBackAt`, `removed`, `restored`, `kept` FROM `importBatchRow`;--> statement-breakpoint
DROP TABLE `importBatchRow`;--> statement-breakpoint
ALTER TABLE `__new_importBatchRow` RENAME TO `importBatchRow`;--> statement-breakpoint
CREATE TABLE `__new_importLineRow` (
	`organizationId` text NOT NULL,
	`id` text NOT NULL,
	`actorId` text NOT NULL,
	`actorName` text NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`createdAt` text NOT NULL,
	`fact` text,
	`pressId` text,
	`operator` text,
	CONSTRAINT `importLineRow_pk` PRIMARY KEY(`organizationId`, `id`),
	CONSTRAINT `fk_importLineRow_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importLineRow_organizationId_encoded" CHECK(typeof("organizationId") = 'text' AND "organizationId" <> ''),
	CONSTRAINT "importLineRow_id_encoded" CHECK(typeof("id") = 'text'),
	CONSTRAINT "importLineRow_actorId_encoded" CHECK(typeof("actorId") = 'text'),
	CONSTRAINT "importLineRow_actorName_encoded" CHECK(typeof("actorName") = 'text' AND "actorName" <> ''),
	CONSTRAINT "importLineRow_action_encoded" CHECK(typeof("action") = 'text' AND "action" IN ('ImportedItems', 'TookBackAnImport', 'Imported', 'TookBack')),
	CONSTRAINT "importLineRow_detail_encoded" CHECK(typeof("detail") = 'text'),
	CONSTRAINT "importLineRow_createdAt_encoded" CHECK(typeof("createdAt") = 'text'),
	CONSTRAINT "importLineRow_fact_encoded" CHECK("fact" IS NULL OR typeof("fact") = 'text'),
	CONSTRAINT "importLineRow_pressId_encoded" CHECK("pressId" IS NULL OR (typeof("pressId") = 'text' AND "pressId" <> '')),
	CONSTRAINT "importLineRow_operator_encoded" CHECK("operator" IS NULL OR (typeof("operator") = 'text' AND "operator" <> '' AND length("operator") <= 200))
);
--> statement-breakpoint
INSERT INTO `__new_importLineRow`(`organizationId`, `id`, `actorId`, `actorName`, `action`, `detail`, `createdAt`, `fact`, `pressId`) SELECT `organizationId`, `id`, `actorId`, `actorName`, `action`, `detail`, `createdAt`, `fact`, `pressId` FROM `importLineRow`;--> statement-breakpoint
DROP TABLE `importLineRow`;--> statement-breakpoint
ALTER TABLE `__new_importLineRow` RENAME TO `importLineRow`;--> statement-breakpoint
CREATE INDEX `importBatchRow_import` ON `importBatchRow` (`organizationId`,`importId`,`confirmedAt`);--> statement-breakpoint
CREATE INDEX `importLineRow_createdAt` ON `importLineRow` (`organizationId`,"createdAt" desc);--> statement-breakpoint
CREATE INDEX `importLineRow_press` ON `importLineRow` (`organizationId`,`pressId`);
-- Add importLineRow.pressId, the press a model line says: the confirm's batch id, or the take-back's command id.
-- Activity shows a model line only once importBatch holds that press, so a press whose D1 write was refused shows its
-- failure line and no model line. NULL on every line already stored: Activity shows none of those, and their own
-- activity lines stay. Its derived check holds a non-empty id. Rebuilt as drizzle-kit writes it; no table refers to
-- importLineRow and no trigger is on it, and its foreign key to organization resolves in this batch under
-- defer_foreign_keys.
PRAGMA defer_foreign_keys = true;--> statement-breakpoint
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
	CONSTRAINT "importLineRow_pressId_encoded" CHECK("pressId" IS NULL OR (typeof("pressId") = 'text' AND "pressId" <> ''))
);
--> statement-breakpoint
INSERT INTO `__new_importLineRow`(`organizationId`, `id`, `actorId`, `actorName`, `action`, `detail`, `createdAt`, `fact`) SELECT `organizationId`, `id`, `actorId`, `actorName`, `action`, `detail`, `createdAt`, `fact` FROM `importLineRow`;--> statement-breakpoint
DROP TABLE `importLineRow`;--> statement-breakpoint
ALTER TABLE `__new_importLineRow` RENAME TO `importLineRow`;--> statement-breakpoint
CREATE INDEX `importLineRow_createdAt` ON `importLineRow` (`organizationId`,"createdAt" desc);--> statement-breakpoint
CREATE INDEX `importLineRow_press` ON `importLineRow` (`organizationId`,`pressId`);
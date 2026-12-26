-- Let importLineRow hold the lines of a confirm and a take-back finished late, and give each older line of the trail
-- the press it tells of. Rebuilt as drizzle-kit writes it; no table refers to importLineRow, no trigger is on it, and
-- its foreign key to organization resolves in this batch under defer_foreign_keys.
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
	`operator` text,
	CONSTRAINT `importLineRow_pk` PRIMARY KEY(`organizationId`, `id`),
	CONSTRAINT `fk_importLineRow_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "importLineRow_organizationId_encoded" CHECK(typeof("organizationId") = 'text' AND "organizationId" <> ''),
	CONSTRAINT "importLineRow_id_encoded" CHECK(typeof("id") = 'text'),
	CONSTRAINT "importLineRow_actorId_encoded" CHECK(typeof("actorId") = 'text'),
	CONSTRAINT "importLineRow_actorName_encoded" CHECK(typeof("actorName") = 'text' AND "actorName" <> ''),
	CONSTRAINT "importLineRow_action_encoded" CHECK(typeof("action") = 'text' AND "action" IN ('ImportedItems', 'TookBackAnImport', 'FinishedACutOffImport', 'FinishedACutOffTakeBack', 'Imported', 'TookBack', 'FinishedImport', 'FinishedTakeBack')),
	CONSTRAINT "importLineRow_detail_encoded" CHECK(typeof("detail") = 'text'),
	CONSTRAINT "importLineRow_createdAt_encoded" CHECK(typeof("createdAt") = 'text'),
	CONSTRAINT "importLineRow_fact_encoded" CHECK("fact" IS NULL OR typeof("fact") = 'text'),
	CONSTRAINT "importLineRow_pressId_encoded" CHECK("pressId" IS NULL OR (typeof("pressId") = 'text' AND "pressId" <> '')),
	CONSTRAINT "importLineRow_operator_encoded" CHECK("operator" IS NULL OR (typeof("operator") = 'text' AND "operator" <> '' AND length("operator") <= 200))
);
--> statement-breakpoint
INSERT INTO `__new_importLineRow`(`organizationId`, `id`, `actorId`, `actorName`, `action`, `detail`, `createdAt`, `fact`, `pressId`, `operator`) SELECT `organizationId`, `id`, `actorId`, `actorName`, `action`, `detail`, `createdAt`, `fact`, `pressId`, `operator` FROM `importLineRow`;--> statement-breakpoint
DROP TABLE `importLineRow`;--> statement-breakpoint
ALTER TABLE `__new_importLineRow` RENAME TO `importLineRow`;--> statement-breakpoint
CREATE INDEX `importLineRow_createdAt` ON `importLineRow` (`organizationId`,"createdAt" desc);--> statement-breakpoint
CREATE INDEX `importLineRow_press` ON `importLineRow` (`organizationId`,`pressId`);--> statement-breakpoint
-- A confirm's line stored before activity.pressId: written at the confirm's own time, by the member who pressed it.
UPDATE `activity` SET `pressId` = (
	SELECT max(b.`id`) FROM `importBatch` b
	WHERE b.`organizationId` = `activity`.`organizationId` AND b.`confirmedById` = `activity`.`actorId`
		AND b.`confirmedAt` = `activity`.`createdAt`
	HAVING count(*) = 1
) WHERE `pressId` IS NULL AND `action` IN ('Imported', 'ImportedItems');--> statement-breakpoint
-- A take-back's line never held its press. The id is the model's where the model took back one of the same confirms, no
-- later than importBatch did: a later one is another take-back, told by its own line. A confirm the model holds under
-- another id has no take-back of the model beside it, so the other confirms of the same take-back name it. Where two
-- take-backs fit, in either table, the line stays.
UPDATE `activity` SET `pressId` = (
	SELECT coalesce(max(r.`takeBackId`), max(b.`takeBackId`)) FROM `importBatch` b
	LEFT JOIN `importBatchRow` r ON r.`organizationId` = b.`organizationId` AND r.`id` = b.`id`
		AND r.`takenBackAt` <= b.`takenBackAt`
	WHERE b.`organizationId` = `activity`.`organizationId` AND b.`takenBackById` = `activity`.`actorId`
		AND b.`takenBackAt` = `activity`.`createdAt`
	HAVING count(DISTINCT b.`takeBackId`) = 1 AND count(DISTINCT r.`takeBackId`) <= 1
) WHERE `pressId` IS NULL AND `action` IN ('TookBack', 'TookBackAnImport', 'FinishedTakeBack', 'FinishedACutOffTakeBack');--> statement-breakpoint
-- What is still without one belongs to a removed import, whose importBatch is gone. The model's own line stays: the
-- nearest within an hour by the same member, of the same file with the same counts, that no other line tells of. A press
-- of an import importBatch still holds is that import's own, whatever its file and counts.
UPDATE `activity` SET `pressId` = (
	SELECT l.`pressId` FROM `importLineRow` l
	JOIN `importBatchRow` r ON r.`organizationId` = l.`organizationId` AND r.`id` = l.`pressId`
	WHERE l.`organizationId` = `activity`.`organizationId` AND l.`actorId` = `activity`.`actorId`
		AND l.`action` IN ('Imported', 'ImportedItems')
		AND json_extract(l.`fact`, '$.fileName') = json_extract(`activity`.`fact`, '$.fileName')
		AND json_extract(l.`fact`, '$.created') = json_extract(`activity`.`fact`, '$.created')
		AND json_extract(l.`fact`, '$.updated') = json_extract(`activity`.`fact`, '$.updated')
		AND abs(julianday(r.`confirmedAt`) - julianday(`activity`.`createdAt`)) * 24 <= 1
		AND NOT EXISTS (SELECT 1 FROM `importBatch` h WHERE h.`organizationId` = r.`organizationId` AND h.`importId` = r.`importId`)
		AND NOT EXISTS (SELECT 1 FROM `activity` a WHERE a.`organizationId` = l.`organizationId` AND a.`pressId` = l.`pressId`
			AND a.`action` IN ('Imported', 'ImportedItems'))
	ORDER BY abs(julianday(r.`confirmedAt`) - julianday(`activity`.`createdAt`)) LIMIT 1
) WHERE `pressId` IS NULL AND `action` IN ('Imported', 'ImportedItems');--> statement-breakpoint
UPDATE `activity` SET `pressId` = (
	SELECT l.`pressId` FROM `importLineRow` l
	JOIN `importBatchRow` r ON r.`organizationId` = l.`organizationId` AND r.`takeBackId` = l.`pressId`
	WHERE l.`organizationId` = `activity`.`organizationId` AND l.`actorId` = `activity`.`actorId`
		AND l.`action` IN ('TookBack', 'TookBackAnImport')
		AND json_extract(l.`fact`, '$.fileName') = json_extract(`activity`.`fact`, '$.fileName')
		AND json_extract(l.`fact`, '$.removed') = json_extract(`activity`.`fact`, '$.removed')
		AND json_extract(l.`fact`, '$.restored') = json_extract(`activity`.`fact`, '$.restored')
		AND json_extract(l.`fact`, '$.kept') = json_extract(`activity`.`fact`, '$.kept')
		AND abs(julianday(r.`takenBackAt`) - julianday(`activity`.`createdAt`)) * 24 <= 1
		AND NOT EXISTS (SELECT 1 FROM `importBatch` h WHERE h.`organizationId` = r.`organizationId` AND h.`importId` = r.`importId`)
		AND NOT EXISTS (SELECT 1 FROM `activity` a WHERE a.`organizationId` = l.`organizationId` AND a.`pressId` = l.`pressId`
			AND a.`action` IN ('TookBack', 'TookBackAnImport', 'FinishedTakeBack', 'FinishedACutOffTakeBack'))
	ORDER BY abs(julianday(r.`takenBackAt`) - julianday(`activity`.`createdAt`)) LIMIT 1
) WHERE `pressId` IS NULL AND `action` IN ('TookBack', 'TookBackAnImport', 'FinishedTakeBack', 'FinishedACutOffTakeBack');--> statement-breakpoint
-- A confirm the model holds under another id than importBatch: the model's one press of the same import within an hour,
-- before any take-back of it, that no other line tells of. A press importBatch holds under the same id is a confirm of
-- its own, told by the model's line. Where two presses or two confirms fit, the line stays.
UPDATE `activity` SET `pressId` = coalesce((
	SELECT max(r.`id`) FROM `importBatch` b
	JOIN `importBatchRow` r ON r.`organizationId` = b.`organizationId` AND r.`importId` = b.`importId`
	WHERE b.`organizationId` = `activity`.`organizationId` AND b.`id` = `activity`.`pressId`
		AND abs(julianday(r.`confirmedAt`) - julianday(b.`confirmedAt`)) * 24 <= 1
		AND (b.`takenBackAt` IS NULL OR r.`confirmedAt` < b.`takenBackAt`)
		AND NOT EXISTS (SELECT 1 FROM `importBatch` h WHERE h.`organizationId` = r.`organizationId` AND h.`id` = r.`id`)
		AND NOT EXISTS (SELECT 1 FROM `activity` a WHERE a.`organizationId` = r.`organizationId` AND a.`pressId` = r.`id`
			AND a.`action` IN ('Imported', 'ImportedItems'))
		AND NOT EXISTS (SELECT 1 FROM `importBatch` o WHERE o.`organizationId` = b.`organizationId`
			AND o.`importId` = b.`importId` AND o.`id` <> b.`id`
			AND abs(julianday(r.`confirmedAt`) - julianday(o.`confirmedAt`)) * 24 <= 1
			AND NOT EXISTS (SELECT 1 FROM `importBatchRow` m WHERE m.`organizationId` = o.`organizationId` AND m.`id` = o.`id`))
	HAVING count(*) = 1
), `pressId`) WHERE `pressId` IS NOT NULL AND `action` IN ('Imported', 'ImportedItems')
	AND NOT EXISTS (SELECT 1 FROM `importBatchRow` m WHERE m.`organizationId` = `activity`.`organizationId` AND m.`id` = `activity`.`pressId`);--> statement-breakpoint
-- A take-back cut off after the model took it was finished in importBatch under an id of its own, whenever somebody next
-- opened the import: the model's one take-back of the same import before then that no other line tells of, and that
-- importBatch does not hold itself.
UPDATE `activity` SET `pressId` = coalesce((
	SELECT max(r.`takeBackId`) FROM `importBatch` b
	JOIN `importBatchRow` r ON r.`organizationId` = b.`organizationId` AND r.`importId` = b.`importId`
	WHERE b.`organizationId` = `activity`.`organizationId` AND b.`takeBackId` = `activity`.`pressId`
		AND r.`takenBackAt` <= b.`takenBackAt`
		AND NOT EXISTS (SELECT 1 FROM `importBatch` h WHERE h.`organizationId` = r.`organizationId` AND h.`takeBackId` = r.`takeBackId`)
		AND NOT EXISTS (SELECT 1 FROM `activity` a WHERE a.`organizationId` = r.`organizationId` AND a.`pressId` = r.`takeBackId`
			AND a.`action` IN ('TookBack', 'TookBackAnImport', 'FinishedTakeBack', 'FinishedACutOffTakeBack'))
	HAVING count(DISTINCT r.`takeBackId`) = 1
), `pressId`) WHERE `pressId` IS NOT NULL
	AND `action` IN ('TookBack', 'TookBackAnImport', 'FinishedTakeBack', 'FinishedACutOffTakeBack')
	AND NOT EXISTS (SELECT 1 FROM `importBatchRow` m WHERE m.`organizationId` = `activity`.`organizationId` AND m.`takeBackId` = `activity`.`pressId`);--> statement-breakpoint
-- The same of an import removed since: a line finished late may be another member's and any time after the press, so the
-- file and the counts alone tell it, and only where one take-back fits.
UPDATE `activity` SET `pressId` = (
	SELECT max(l.`pressId`) FROM `importLineRow` l
	JOIN `importBatchRow` r ON r.`organizationId` = l.`organizationId` AND r.`takeBackId` = l.`pressId`
	WHERE l.`organizationId` = `activity`.`organizationId`
		AND l.`action` IN ('TookBack', 'TookBackAnImport')
		AND json_extract(l.`fact`, '$.fileName') = json_extract(`activity`.`fact`, '$.fileName')
		AND json_extract(l.`fact`, '$.removed') = json_extract(`activity`.`fact`, '$.removed')
		AND json_extract(l.`fact`, '$.restored') = json_extract(`activity`.`fact`, '$.restored')
		AND json_extract(l.`fact`, '$.kept') = json_extract(`activity`.`fact`, '$.kept')
		AND r.`takenBackAt` <= `activity`.`createdAt`
		AND NOT EXISTS (SELECT 1 FROM `importBatch` h WHERE h.`organizationId` = r.`organizationId` AND h.`importId` = r.`importId`)
		AND NOT EXISTS (SELECT 1 FROM `activity` a WHERE a.`organizationId` = l.`organizationId` AND a.`pressId` = l.`pressId`
			AND a.`action` IN ('TookBack', 'TookBackAnImport', 'FinishedTakeBack', 'FinishedACutOffTakeBack'))
	HAVING count(DISTINCT l.`pressId`) = 1
) WHERE `pressId` IS NULL AND `action` IN ('FinishedTakeBack', 'FinishedACutOffTakeBack');

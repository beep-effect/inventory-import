-- Add who last changed an item and when to itemRow, and to itemRowCopy the same three as the row held them before the
-- replace that made the copy, so a take-back can put them back. The columns are added in place, each with its named
-- check: no row is emptied, no rowid moves, and the search triggers stay (they follow `fields` alone). Last come the two
-- indexes that find what an import created and replaced by the import.
ALTER TABLE `itemRow` ADD COLUMN `changedById` text CONSTRAINT "itemRow_changedById_encoded" CHECK("changedById" IS NULL OR typeof("changedById") = 'text');--> statement-breakpoint
ALTER TABLE `itemRow` ADD COLUMN `changedBy` text CONSTRAINT "itemRow_changedBy_encoded" CHECK("changedBy" IS NULL OR typeof("changedBy") = 'text');--> statement-breakpoint
ALTER TABLE `itemRow` ADD COLUMN `changedAt` text CONSTRAINT "itemRow_changedAt_encoded" CHECK("changedAt" IS NULL OR typeof("changedAt") = 'text');--> statement-breakpoint
ALTER TABLE `itemRowCopy` ADD COLUMN `changedById` text CONSTRAINT "itemRowCopy_changedById_encoded" CHECK("changedById" IS NULL OR typeof("changedById") = 'text');--> statement-breakpoint
ALTER TABLE `itemRowCopy` ADD COLUMN `changedBy` text CONSTRAINT "itemRowCopy_changedBy_encoded" CHECK("changedBy" IS NULL OR typeof("changedBy") = 'text');--> statement-breakpoint
ALTER TABLE `itemRowCopy` ADD COLUMN `changedAt` text CONSTRAINT "itemRowCopy_changedAt_encoded" CHECK("changedAt" IS NULL OR typeof("changedAt") = 'text');--> statement-breakpoint
-- The rows stored already take what `item` says of the same item, matched as an edit is mirrored: the organization and
-- the SKU key make the model's name for it. An item that `item` does not hold keeps the three empty.
UPDATE `itemRow` SET (`changedById`, `changedBy`, `changedAt`) = (
  SELECT i.`updatedById`, i.`updatedBy`, i.`updatedAt` FROM `item` AS i
  WHERE i.`organizationId` = `itemRow`.`organizationId`
    AND i.`skuKey` = substr(`itemRow`.`item`, length(`itemRow`.`organizationId`) + 2)
    AND i.`organizationId` || '/' || i.`skuKey` = `itemRow`.`item`
);--> statement-breakpoint
-- A copy takes what `importReplaced` kept of the item at the same confirm.
UPDATE `itemRowCopy` SET (`changedById`, `changedBy`, `changedAt`) = (
  SELECT r.`updatedById`, r.`updatedBy`, r.`updatedAt` FROM `item` AS i
  JOIN `importReplaced` AS r
    ON r.`organizationId` = i.`organizationId` AND r.`batchId` = `itemRowCopy`.`confirm` AND r.`itemId` = i.`id`
  WHERE i.`organizationId` = `itemRowCopy`.`organizationId`
    AND i.`skuKey` = substr(`itemRowCopy`.`item`, length(`itemRowCopy`.`organizationId`) + 2)
    AND i.`organizationId` || '/' || i.`skuKey` = `itemRowCopy`.`item`
);--> statement-breakpoint
CREATE INDEX `itemRow_import` ON `itemRow` (`organizationId`,`importId`);--> statement-breakpoint
CREATE INDEX `itemRowCopy_import` ON `itemRowCopy` (`organizationId`,`importId`,`restored`);

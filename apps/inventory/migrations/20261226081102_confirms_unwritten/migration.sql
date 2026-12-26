UPDATE `importDraft` SET `draftStanding` = `status` WHERE `draftChange` = 0 AND `status` <> 'Open';--> statement-breakpoint
CREATE INDEX `importBatchRow_unwritten` ON `importBatchRow` (`organizationId`,`importId`) WHERE "created" IS NULL;

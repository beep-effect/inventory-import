UPDATE `importDraft` SET `draftStanding` = `status` WHERE `draftChange` = 0 AND `draftStanding` = 'Open' AND `status` <> 'Open';--> statement-breakpoint
CREATE INDEX `importBatchRow_unwritten` ON `importBatchRow` (`organizationId`,`importId`) WHERE "created" IS NULL;

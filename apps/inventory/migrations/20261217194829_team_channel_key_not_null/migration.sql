-- Rebuild teamChannel with its organizationId key declared NOT NULL, as the table declaration says. Rows and rowid are
-- copied, no table refers to teamChannel, no trigger or index is on it, and its foreign keys resolve in this batch
-- under defer_foreign_keys.
PRAGMA defer_foreign_keys = true;--> statement-breakpoint
CREATE TABLE `__new_teamChannel` (
	`organizationId` text PRIMARY KEY NOT NULL,
	`channelId` text NOT NULL,
	`setBy` text NOT NULL,
	`setAt` text NOT NULL,
	CONSTRAINT `fk_teamChannel_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT `fk_teamChannel_organizationId_setBy_member_organizationId_id_fk` FOREIGN KEY (`organizationId`,`setBy`) REFERENCES `member`(`organizationId`,`id`),
	CONSTRAINT "teamChannel_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "teamChannel_channelId_encoded" CHECK(typeof("channelId") = 'text'),
	CONSTRAINT "teamChannel_setBy_encoded" CHECK(typeof("setBy") = 'text'),
	CONSTRAINT "teamChannel_setAt_encoded" CHECK(typeof("setAt") = 'text')
);
--> statement-breakpoint
INSERT INTO `__new_teamChannel`(`rowid`, `organizationId`, `channelId`, `setBy`, `setAt`) SELECT `rowid`, `organizationId`, `channelId`, `setBy`, `setAt` FROM `teamChannel`;--> statement-breakpoint
DROP TABLE `teamChannel`;--> statement-breakpoint
ALTER TABLE `__new_teamChannel` RENAME TO `teamChannel`;

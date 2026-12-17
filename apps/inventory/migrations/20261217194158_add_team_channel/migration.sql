CREATE TABLE `teamChannel` (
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

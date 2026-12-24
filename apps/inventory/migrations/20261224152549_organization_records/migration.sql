CREATE TABLE `organizationDeparture` (
	`organizationId` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	CONSTRAINT `fk_organizationDeparture_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`) ON DELETE CASCADE,
	CONSTRAINT "organizationDeparture_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "organizationDeparture_slug_encoded" CHECK(typeof("slug") = 'text' AND "slug" <> '')
);
--> statement-breakpoint
CREATE TABLE `organizationRecord` (
	`organizationId` text NOT NULL,
	`aggregate` text NOT NULL,
	`instance` text NOT NULL,
	CONSTRAINT `organizationRecord_pk` PRIMARY KEY(`organizationId`, `aggregate`, `instance`),
	CONSTRAINT "organizationRecord_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "organizationRecord_aggregate_encoded" CHECK(typeof("aggregate") = 'text' AND "aggregate" IN ('Row', 'Group', 'Upload', 'Item', 'Import', 'WorkItem', 'Allowance', 'MemberAccount', 'Member', 'Organization')),
	CONSTRAINT "organizationRecord_instance_encoded" CHECK(typeof("instance") = 'text' AND "instance" <> '')
);
--> statement-breakpoint
CREATE TABLE `organizationWriter` (
	`organizationId` text NOT NULL,
	`ticket` text NOT NULL,
	CONSTRAINT `organizationWriter_pk` PRIMARY KEY(`organizationId`, `ticket`),
	CONSTRAINT `fk_organizationWriter_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`),
	CONSTRAINT "organizationWriter_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "organizationWriter_ticket_encoded" CHECK(typeof("ticket") = 'text' AND "ticket" <> '')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `organizationRecord_instance_uidx` ON `organizationRecord` (`aggregate`,`instance`);
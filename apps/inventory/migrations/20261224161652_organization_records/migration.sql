CREATE TABLE `demoReturn` (
	`userId` text PRIMARY KEY NOT NULL,
	`origin` text NOT NULL,
	`email` text NOT NULL,
	`digest` text UNIQUE,
	`expiresAt` date,
	`resendAt` date,
	CONSTRAINT `fk_demoReturn_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT "demoReturn_userId_encoded" CHECK(typeof("userId") = 'text'),
	CONSTRAINT "demoReturn_origin_encoded" CHECK(typeof("origin") = 'text'),
	CONSTRAINT "demoReturn_email_encoded" CHECK(typeof("email") = 'text' AND length("email") <= 254),
	CONSTRAINT "demoReturn_digest_encoded" CHECK("digest" IS NULL OR typeof("digest") = 'text'),
	CONSTRAINT "demoReturn_expiresAt_encoded" CHECK("expiresAt" IS NULL OR typeof("expiresAt") = 'text'),
	CONSTRAINT "demoReturn_resendAt_encoded" CHECK("resendAt" IS NULL OR typeof("resendAt") = 'text'),
	CONSTRAINT "demoReturn_expiresAt_pair" CHECK(("digest" IS NULL) = ("expiresAt" IS NULL))
);
--> statement-breakpoint
CREATE TABLE `organizationDeparture` (
	`organizationId` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`holder` text,
	`expiresAt` integer NOT NULL,
	`unresolved` integer,
	`abandoned` integer NOT NULL,
	`repositoryId` text,
	`recorded` integer NOT NULL,
	CONSTRAINT `fk_organizationDeparture_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`) ON DELETE CASCADE,
	CONSTRAINT "organizationDeparture_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "organizationDeparture_slug_encoded" CHECK(typeof("slug") = 'text' AND "slug" <> ''),
	CONSTRAINT "organizationDeparture_holder_encoded" CHECK("holder" IS NULL OR (typeof("holder") = 'text' AND "holder" <> '')),
	CONSTRAINT "organizationDeparture_expiresAt_encoded" CHECK(typeof("expiresAt") = 'integer' AND "expiresAt" >= 0),
	CONSTRAINT "organizationDeparture_unresolved_encoded" CHECK("unresolved" IS NULL OR (typeof("unresolved") = 'integer' AND "unresolved" >= 0)),
	CONSTRAINT "organizationDeparture_abandoned_encoded" CHECK(typeof("abandoned") = 'integer' AND "abandoned" >= 0),
	CONSTRAINT "organizationDeparture_repositoryId_encoded" CHECK("repositoryId" IS NULL OR (typeof("repositoryId") = 'text' AND "repositoryId" <> '')),
	CONSTRAINT "organizationDeparture_recorded_encoded" CHECK(typeof("recorded") = 'integer' AND "recorded" IN (0, 1))
);
--> statement-breakpoint
CREATE TABLE `organizationRecord` (
	`organizationId` text NOT NULL,
	`aggregate` text NOT NULL,
	`instance` text NOT NULL,
	`acknowledged` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `organizationRecord_pk` PRIMARY KEY(`organizationId`, `aggregate`, `instance`),
	CONSTRAINT "organizationRecord_organizationId_encoded" CHECK((typeof("organizationId") = 'text' AND "organizationId" IN ('/unresolved')) OR typeof("organizationId") = 'text'),
	CONSTRAINT "organizationRecord_aggregate_encoded" CHECK(typeof("aggregate") = 'text' AND "aggregate" IN ('Row', 'Group', 'Upload', 'Item', 'Import', 'WorkItem', 'Allowance', 'MemberAccount', 'Member', 'Organization')),
	CONSTRAINT "organizationRecord_instance_encoded" CHECK(typeof("instance") = 'text' AND "instance" <> ''),
	CONSTRAINT "organizationRecord_acknowledged_encoded" CHECK(typeof("acknowledged") = 'integer' AND "acknowledged" >= 0)
);
--> statement-breakpoint
CREATE TABLE `organizationWriter` (
	`organizationId` text NOT NULL,
	`ticket` text NOT NULL,
	`admittedAt` integer,
	`stream` text DEFAULT '' NOT NULL,
	CONSTRAINT `organizationWriter_pk` PRIMARY KEY(`organizationId`, `stream`, `ticket`),
	CONSTRAINT "organizationWriter_organizationId_encoded" CHECK(typeof("organizationId") = 'text'),
	CONSTRAINT "organizationWriter_ticket_encoded" CHECK(typeof("ticket") = 'text' AND "ticket" <> ''),
	CONSTRAINT "organizationWriter_admittedAt_encoded" CHECK("admittedAt" IS NULL OR (typeof("admittedAt") = 'integer' AND "admittedAt" >= 0)),
	CONSTRAINT "organizationWriter_stream_encoded" CHECK(typeof("stream") = 'text')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `demoReturn_origin_email` ON `demoReturn` (`origin`,`email`);--> statement-breakpoint
CREATE INDEX `organizationRecord_pass_idx` ON `organizationRecord` (`organizationId`,`acknowledged`,"aggregate" || '/' || "instance");--> statement-breakpoint
CREATE UNIQUE INDEX `organizationRecord_instance_uidx` ON `organizationRecord` (`aggregate`,`instance`);
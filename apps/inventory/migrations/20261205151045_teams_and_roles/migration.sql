CREATE TABLE `organizationRole` (
	`id` text PRIMARY KEY,
	`organizationId` text NOT NULL,
	`role` text NOT NULL,
	`permission` text NOT NULL,
	`base` text NOT NULL,
	`createdAt` date DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updatedAt` date,
	CONSTRAINT `fk_organizationRole_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`) ON DELETE CASCADE,
	CONSTRAINT "organizationRole_id_encoded" CHECK((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "organizationRole_organizationId_encoded" CHECK((typeof("organizationId") = 'text') AND ("organizationId" IS NULL OR (length("organizationId") BETWEEN 1 AND 64 AND instr("organizationId", char(0)) = 0 AND "organizationId" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "organizationRole_role_encoded" CHECK(typeof("role") = 'text'),
	CONSTRAINT "organizationRole_permission_encoded" CHECK(typeof("permission") = 'text'),
	CONSTRAINT "organizationRole_base_encoded" CHECK(typeof("base") = 'text' AND "base" IN ('viewer', 'editor', 'admin')),
	CONSTRAINT "organizationRole_createdAt_encoded" CHECK((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"))),
	CONSTRAINT "organizationRole_updatedAt_encoded" CHECK(("updatedAt" IS NULL OR typeof("updatedAt") = 'text') AND ("updatedAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt")))
);
--> statement-breakpoint
CREATE TABLE `team` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`memberCount` integer DEFAULT 0 NOT NULL,
	`organizationId` text NOT NULL,
	`createdAt` date NOT NULL,
	`updatedAt` date,
	CONSTRAINT `fk_team_organizationId_organization_id_fk` FOREIGN KEY (`organizationId`) REFERENCES `organization`(`id`) ON DELETE CASCADE,
	CONSTRAINT "team_id_encoded" CHECK((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "team_name_encoded" CHECK(typeof("name") = 'text'),
	CONSTRAINT "team_memberCount_encoded" CHECK(typeof("memberCount") = 'integer' AND "memberCount" >= 0),
	CONSTRAINT "team_organizationId_encoded" CHECK((typeof("organizationId") = 'text') AND ("organizationId" IS NULL OR (length("organizationId") BETWEEN 1 AND 64 AND instr("organizationId", char(0)) = 0 AND "organizationId" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "team_createdAt_encoded" CHECK((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"))),
	CONSTRAINT "team_updatedAt_encoded" CHECK(("updatedAt" IS NULL OR typeof("updatedAt") = 'text') AND ("updatedAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt")))
);
--> statement-breakpoint
CREATE TABLE `teamMember` (
	`id` text PRIMARY KEY,
	`teamId` text NOT NULL,
	`userId` text NOT NULL,
	`membershipKey` text UNIQUE,
	`createdAt` date,
	CONSTRAINT `fk_teamMember_teamId_team_id_fk` FOREIGN KEY (`teamId`) REFERENCES `team`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_teamMember_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT "teamMember_id_encoded" CHECK((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "teamMember_teamId_encoded" CHECK(typeof("teamId") = 'text'),
	CONSTRAINT "teamMember_userId_encoded" CHECK((typeof("userId") = 'text') AND ("userId" IS NULL OR (length("userId") BETWEEN 1 AND 64 AND instr("userId", char(0)) = 0 AND "userId" NOT GLOB '*[^A-Za-z0-9_-]*'))),
	CONSTRAINT "teamMember_membershipKey_encoded" CHECK("membershipKey" IS NULL OR typeof("membershipKey") = 'text'),
	CONSTRAINT "teamMember_createdAt_encoded" CHECK(("createdAt" IS NULL OR typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt")))
);
--> statement-breakpoint
ALTER TABLE `invitation` ADD COLUMN `teamId` text CONSTRAINT "invitation_teamId_encoded" CHECK("teamId" IS NULL OR typeof("teamId") = 'text');--> statement-breakpoint
ALTER TABLE `member` ADD COLUMN `definedRole` text CONSTRAINT "member_definedRole_encoded" CHECK("definedRole" IS NULL OR typeof("definedRole") = 'text');--> statement-breakpoint
ALTER TABLE `session` ADD COLUMN `activeTeamId` text CONSTRAINT "session_activeTeamId_encoded" CHECK("activeTeamId" IS NULL OR typeof("activeTeamId") = 'text');--> statement-breakpoint
CREATE INDEX `organizationRole_organizationId_idx` ON `organizationRole` (`organizationId`);--> statement-breakpoint
CREATE INDEX `organizationRole_role_idx` ON `organizationRole` (`role`);--> statement-breakpoint
CREATE UNIQUE INDEX `organizationRole_organizationId_role_uidx` ON `organizationRole` (`organizationId`,`role`);--> statement-breakpoint
CREATE INDEX `team_organizationId_idx` ON `team` (`organizationId`);--> statement-breakpoint
CREATE INDEX `teamMember_teamId_idx` ON `teamMember` (`teamId`);--> statement-breakpoint
CREATE INDEX `teamMember_userId_idx` ON `teamMember` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `teamMember_teamId_userId_uidx` ON `teamMember` (`teamId`,`userId`);

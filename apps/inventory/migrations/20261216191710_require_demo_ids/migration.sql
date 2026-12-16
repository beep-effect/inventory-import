CREATE TABLE `__new_demoInvitation` (
	`invitationId` text PRIMARY KEY NOT NULL,
	`origin` text NOT NULL,
	`email` text NOT NULL,
	`issuerId` text NOT NULL,
	`userId` text UNIQUE,
	`digest` text UNIQUE,
	`expiresAt` date,
	`resendAt` date,
	CONSTRAINT `fk_demoInvitation_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`),
	CONSTRAINT "demoInvitation_invitationId_encoded" CHECK(typeof("invitationId") = 'text'),
	CONSTRAINT "demoInvitation_origin_encoded" CHECK(typeof("origin") = 'text'),
	CONSTRAINT "demoInvitation_email_encoded" CHECK(typeof("email") = 'text' AND length("email") <= 254),
	CONSTRAINT "demoInvitation_issuerId_encoded" CHECK(typeof("issuerId") = 'text'),
	CONSTRAINT "demoInvitation_userId_encoded" CHECK("userId" IS NULL OR typeof("userId") = 'text'),
	CONSTRAINT "demoInvitation_digest_encoded" CHECK("digest" IS NULL OR typeof("digest") = 'text'),
	CONSTRAINT "demoInvitation_expiresAt_encoded" CHECK("expiresAt" IS NULL OR typeof("expiresAt") = 'text'),
	CONSTRAINT "demoInvitation_resendAt_encoded" CHECK("resendAt" IS NULL OR typeof("resendAt") = 'text'),
	CONSTRAINT "demoInvitation_expiresAt_pair" CHECK(("digest" IS NULL) = ("expiresAt" IS NULL))
);
--> statement-breakpoint
INSERT INTO `__new_demoInvitation`(`invitationId`, `origin`, `email`, `issuerId`, `userId`, `digest`, `expiresAt`, `resendAt`) SELECT `invitationId`, `origin`, `email`, `issuerId`, `userId`, `digest`, `expiresAt`, `resendAt` FROM `demoInvitation`;--> statement-breakpoint
DROP TABLE `demoInvitation`;--> statement-breakpoint
ALTER TABLE `__new_demoInvitation` RENAME TO `demoInvitation`;--> statement-breakpoint
CREATE UNIQUE INDEX `demoInvitation_origin_email` ON `demoInvitation` (`origin`,`email`);--> statement-breakpoint
CREATE TABLE `__new_passkey` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text,
	`publicKey` text NOT NULL,
	`userId` text NOT NULL,
	`credentialID` text NOT NULL,
	`counter` integer NOT NULL,
	`deviceType` text NOT NULL,
	`backedUp` integer NOT NULL,
	`transports` text,
	`createdAt` date,
	`aaguid` text,
	CONSTRAINT `fk_passkey_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE,
	CONSTRAINT "passkey_id_shape" CHECK("id" IS NULL OR (typeof("id") = 'text' AND length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*')),
	CONSTRAINT "passkey_name_text" CHECK("name" IS NULL OR typeof("name") = 'text'),
	CONSTRAINT "passkey_publicKey_text" CHECK("publicKey" IS NULL OR typeof("publicKey") = 'text'),
	CONSTRAINT "passkey_userId_text" CHECK("userId" IS NULL OR typeof("userId") = 'text'),
	CONSTRAINT "passkey_credentialID_text" CHECK("credentialID" IS NULL OR typeof("credentialID") = 'text'),
	CONSTRAINT "passkey_counter_integer" CHECK("counter" IS NULL OR typeof("counter") = 'integer'),
	CONSTRAINT "passkey_deviceType_text" CHECK("deviceType" IS NULL OR typeof("deviceType") = 'text'),
	CONSTRAINT "passkey_backedUp_integer" CHECK("backedUp" IS NULL OR typeof("backedUp") = 'integer'),
	CONSTRAINT "passkey_transports_text" CHECK("transports" IS NULL OR typeof("transports") = 'text'),
	CONSTRAINT "passkey_createdAt_instant" CHECK("createdAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"),
	CONSTRAINT "passkey_aaguid_text" CHECK("aaguid" IS NULL OR typeof("aaguid") = 'text')
);
--> statement-breakpoint
INSERT INTO `__new_passkey`(`id`, `name`, `publicKey`, `userId`, `credentialID`, `counter`, `deviceType`, `backedUp`, `transports`, `createdAt`, `aaguid`) SELECT `id`, `name`, `publicKey`, `userId`, `credentialID`, `counter`, `deviceType`, `backedUp`, `transports`, `createdAt`, `aaguid` FROM `passkey`;--> statement-breakpoint
DROP TABLE `passkey`;--> statement-breakpoint
ALTER TABLE `__new_passkey` RENAME TO `passkey`;--> statement-breakpoint
CREATE UNIQUE INDEX `passkey_credentialID_uidx` ON `passkey` (`credentialID`);--> statement-breakpoint
CREATE INDEX `passkey_userId_idx` ON `passkey` (`userId`);
-- The id column is the table's primary key and is never empty: SQLite keeps NOT NULL only when it is written.
CREATE TABLE `deviceCode` (
	`id` text PRIMARY KEY NOT NULL,
	`deviceCode` text NOT NULL,
	`userCode` text NOT NULL,
	`userId` text,
	`expiresAt` date NOT NULL,
	`status` text NOT NULL,
	`lastPolledAt` date,
	`pollingInterval` integer,
	`clientId` text,
	`scope` text,
	`oauthClientId` text,
	`resources` text,
	CONSTRAINT "deviceCode_id_shape" CHECK("id" IS NULL OR (typeof("id") = 'text' AND length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*')),
	CONSTRAINT "deviceCode_deviceCode_text" CHECK("deviceCode" IS NULL OR typeof("deviceCode") = 'text'),
	CONSTRAINT "deviceCode_userCode_text" CHECK("userCode" IS NULL OR typeof("userCode") = 'text'),
	CONSTRAINT "deviceCode_userId_text" CHECK("userId" IS NULL OR typeof("userId") = 'text'),
	CONSTRAINT "deviceCode_expiresAt_instant" CHECK("expiresAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "expiresAt", '+0 days') IS "expiresAt"),
	CONSTRAINT "deviceCode_status_text" CHECK("status" IS NULL OR typeof("status") = 'text'),
	CONSTRAINT "deviceCode_lastPolledAt_instant" CHECK("lastPolledAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "lastPolledAt", '+0 days') IS "lastPolledAt"),
	CONSTRAINT "deviceCode_pollingInterval_integer" CHECK("pollingInterval" IS NULL OR typeof("pollingInterval") = 'integer'),
	CONSTRAINT "deviceCode_clientId_text" CHECK("clientId" IS NULL OR typeof("clientId") = 'text'),
	CONSTRAINT "deviceCode_scope_text" CHECK("scope" IS NULL OR typeof("scope") = 'text'),
	CONSTRAINT "deviceCode_oauthClientId_text" CHECK("oauthClientId" IS NULL OR typeof("oauthClientId") = 'text'),
	CONSTRAINT "deviceCode_resources_text" CHECK("resources" IS NULL OR typeof("resources") = 'text')
);
--> statement-breakpoint
CREATE UNIQUE INDEX `deviceCode_deviceCode_uidx` ON `deviceCode` (`deviceCode`);--> statement-breakpoint
CREATE UNIQUE INDEX `deviceCode_userCode_uidx` ON `deviceCode` (`userCode`);
-- The key column is the table's primary key and is never empty: SQLite keeps NOT NULL only when it is written.
CREATE TABLE `__new_apikey` (
	`id` text PRIMARY KEY NOT NULL,
	`configId` text NOT NULL,
	`name` text,
	`start` text,
	`referenceId` text NOT NULL,
	`prefix` text,
	`key` text NOT NULL,
	`refillInterval` integer,
	`refillAmount` integer,
	`lastRefillAt` date,
	`enabled` integer,
	`rateLimitEnabled` integer,
	`rateLimitTimeWindow` integer,
	`rateLimitMax` integer,
	`requestCount` integer,
	`remaining` integer,
	`lastRequest` date,
	`expiresAt` date,
	`createdAt` date NOT NULL,
	`updatedAt` date NOT NULL,
	`permissions` text,
	`metadata` text,
	CONSTRAINT "apikey_id_shape" CHECK("id" IS NULL OR (typeof("id") = 'text' AND length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*')),
	CONSTRAINT "apikey_configId_text" CHECK("configId" IS NULL OR typeof("configId") = 'text'),
	CONSTRAINT "apikey_name_text" CHECK("name" IS NULL OR typeof("name") = 'text'),
	CONSTRAINT "apikey_start_text" CHECK("start" IS NULL OR typeof("start") = 'text'),
	CONSTRAINT "apikey_referenceId_text" CHECK("referenceId" IS NULL OR typeof("referenceId") = 'text'),
	CONSTRAINT "apikey_prefix_text" CHECK("prefix" IS NULL OR typeof("prefix") = 'text'),
	CONSTRAINT "apikey_key_text" CHECK("key" IS NULL OR typeof("key") = 'text'),
	CONSTRAINT "apikey_refillInterval_integer" CHECK("refillInterval" IS NULL OR typeof("refillInterval") = 'integer'),
	CONSTRAINT "apikey_refillAmount_integer" CHECK("refillAmount" IS NULL OR typeof("refillAmount") = 'integer'),
	CONSTRAINT "apikey_lastRefillAt_instant" CHECK("lastRefillAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "lastRefillAt", '+0 days') IS "lastRefillAt"),
	CONSTRAINT "apikey_enabled_integer" CHECK("enabled" IS NULL OR typeof("enabled") = 'integer'),
	CONSTRAINT "apikey_rateLimitEnabled_integer" CHECK("rateLimitEnabled" IS NULL OR typeof("rateLimitEnabled") = 'integer'),
	CONSTRAINT "apikey_rateLimitTimeWindow_integer" CHECK("rateLimitTimeWindow" IS NULL OR typeof("rateLimitTimeWindow") = 'integer'),
	CONSTRAINT "apikey_rateLimitMax_integer" CHECK("rateLimitMax" IS NULL OR typeof("rateLimitMax") = 'integer'),
	CONSTRAINT "apikey_requestCount_integer" CHECK("requestCount" IS NULL OR typeof("requestCount") = 'integer'),
	CONSTRAINT "apikey_remaining_integer" CHECK("remaining" IS NULL OR typeof("remaining") = 'integer'),
	CONSTRAINT "apikey_lastRequest_instant" CHECK("lastRequest" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "lastRequest", '+0 days') IS "lastRequest"),
	CONSTRAINT "apikey_expiresAt_instant" CHECK("expiresAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "expiresAt", '+0 days') IS "expiresAt"),
	CONSTRAINT "apikey_createdAt_instant" CHECK("createdAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"),
	CONSTRAINT "apikey_updatedAt_instant" CHECK("updatedAt" IS NULL OR strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt"),
	CONSTRAINT "apikey_permissions_text" CHECK("permissions" IS NULL OR typeof("permissions") = 'text'),
	CONSTRAINT "apikey_metadata_text" CHECK("metadata" IS NULL OR typeof("metadata") = 'text')
);
--> statement-breakpoint
INSERT INTO `__new_apikey`(`id`, `configId`, `name`, `start`, `referenceId`, `prefix`, `key`, `refillInterval`, `refillAmount`, `lastRefillAt`, `enabled`, `rateLimitEnabled`, `rateLimitTimeWindow`, `rateLimitMax`, `requestCount`, `remaining`, `lastRequest`, `expiresAt`, `createdAt`, `updatedAt`, `permissions`, `metadata`) SELECT `id`, `configId`, `name`, `start`, `referenceId`, `prefix`, `key`, `refillInterval`, `refillAmount`, `lastRefillAt`, `enabled`, `rateLimitEnabled`, `rateLimitTimeWindow`, `rateLimitMax`, `requestCount`, `remaining`, `lastRequest`, `expiresAt`, `createdAt`, `updatedAt`, `permissions`, `metadata` FROM `apikey`;--> statement-breakpoint
DROP TABLE `apikey`;--> statement-breakpoint
ALTER TABLE `__new_apikey` RENAME TO `apikey`;--> statement-breakpoint
CREATE INDEX `apikey_configId_idx` ON `apikey` (`configId`);--> statement-breakpoint
CREATE INDEX `apikey_referenceId_idx` ON `apikey` (`referenceId`);--> statement-breakpoint
CREATE INDEX `apikey_key_idx` ON `apikey` (`key`);

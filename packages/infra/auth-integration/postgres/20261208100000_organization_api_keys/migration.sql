CREATE TABLE "apikey" (
  "id" text PRIMARY KEY NOT NULL,
  "configId" text NOT NULL,
  "name" text,
  "start" text,
  "referenceId" text NOT NULL,
  "prefix" text,
  "key" text NOT NULL,
  "refillInterval" integer,
  "refillAmount" integer,
  "lastRefillAt" timestamp,
  "enabled" boolean,
  "rateLimitEnabled" boolean,
  "rateLimitTimeWindow" integer,
  "rateLimitMax" integer,
  "requestCount" integer,
  "remaining" integer,
  "lastRequest" timestamp,
  "expiresAt" timestamp,
  "createdAt" timestamp NOT NULL,
  "updatedAt" timestamp NOT NULL,
  "permissions" text,
  "metadata" text
);
--> statement-breakpoint
CREATE INDEX "apikey_configId_idx" ON "apikey" ("configId");
--> statement-breakpoint
CREATE INDEX "apikey_referenceId_idx" ON "apikey" ("referenceId");
--> statement-breakpoint
CREATE INDEX "apikey_key_idx" ON "apikey" ("key");

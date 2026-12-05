CREATE TABLE "deviceCode" (
  "id" text PRIMARY KEY NOT NULL,
  "deviceCode" text NOT NULL,
  "userCode" text NOT NULL,
  "userId" text,
  "expiresAt" timestamp NOT NULL,
  "status" text NOT NULL,
  "lastPolledAt" timestamp,
  "pollingInterval" integer,
  "clientId" text,
  "scope" text,
  "oauthClientId" text,
  "resources" jsonb
);
--> statement-breakpoint
CREATE UNIQUE INDEX "deviceCode_deviceCode_uidx" ON "deviceCode" ("deviceCode");
--> statement-breakpoint
CREATE UNIQUE INDEX "deviceCode_userCode_uidx" ON "deviceCode" ("userCode");

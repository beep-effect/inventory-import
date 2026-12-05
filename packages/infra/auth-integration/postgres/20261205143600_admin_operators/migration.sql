CREATE TABLE "operatorActivity" (
	"id" text PRIMARY KEY,
	"operatorId" text NOT NULL,
	"operatorName" text NOT NULL,
	"memberId" text NOT NULL,
	"memberName" text NOT NULL,
	"action" text NOT NULL,
	"createdAt" timestamp NOT NULL
);

--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "impersonatedBy" text;
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "role" text;
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banned" boolean DEFAULT false;
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banReason" text;
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banExpires" timestamp;
--> statement-breakpoint
CREATE INDEX "operatorActivity_member_created_idx" ON "operatorActivity" ("memberId","createdAt");
--> statement-breakpoint
CREATE OR REPLACE VIEW "directorySession" AS SELECT s.* FROM session s
  WHERE EXISTS (SELECT 1 FROM "directoryLink" d WHERE d."userId"=s."userId"
    AND d."organizationId"=s."activeOrganizationId" AND NOT d.active)
  WITH LOCAL CHECK OPTION;

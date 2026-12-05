CREATE TABLE "accountRecovery" (
	"id" text PRIMARY KEY,
	"memberId" text NOT NULL,
	"operatorId" text NOT NULL,
	"operatorName" text NOT NULL,
	"createdAt" timestamp with time zone NOT NULL
);

--> statement-breakpoint
CREATE INDEX "accountRecovery_member_created_idx" ON "accountRecovery" ("memberId","createdAt");

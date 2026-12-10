CREATE TABLE "organizationRole" (
	"id" text PRIMARY KEY,
	"organizationId" text NOT NULL,
	"role" text NOT NULL,
	"permission" text NOT NULL,
	"base" text NOT NULL,
	"createdAt" timestamp DEFAULT now() NOT NULL,
	"updatedAt" timestamp
);

--> statement-breakpoint
CREATE TABLE "team" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"memberCount" integer DEFAULT 0 NOT NULL,
	"organizationId" text NOT NULL,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp
);

--> statement-breakpoint
CREATE TABLE "teamMember" (
	"id" text PRIMARY KEY,
	"teamId" text NOT NULL,
	"userId" text NOT NULL,
	"membershipKey" text UNIQUE,
	"createdAt" timestamp
);

--> statement-breakpoint
ALTER TABLE "invitation" ADD COLUMN "teamId" text;

--> statement-breakpoint
ALTER TABLE "member" ADD COLUMN "definedRole" text;

--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "activeTeamId" text;

--> statement-breakpoint
CREATE INDEX "organizationRole_organizationId_idx" ON "organizationRole" ("organizationId");

--> statement-breakpoint
CREATE INDEX "organizationRole_role_idx" ON "organizationRole" ("role");

--> statement-breakpoint
CREATE INDEX "team_organizationId_idx" ON "team" ("organizationId");

--> statement-breakpoint
CREATE INDEX "teamMember_teamId_idx" ON "teamMember" ("teamId");

--> statement-breakpoint
CREATE INDEX "teamMember_userId_idx" ON "teamMember" ("userId");

--> statement-breakpoint
ALTER TABLE "organizationRole" ADD CONSTRAINT "organizationRole_organizationId_organization_id_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE;

--> statement-breakpoint
ALTER TABLE "team" ADD CONSTRAINT "team_organizationId_organization_id_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE;

--> statement-breakpoint
ALTER TABLE "teamMember" ADD CONSTRAINT "teamMember_teamId_team_id_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE CASCADE;

--> statement-breakpoint
ALTER TABLE "teamMember" ADD CONSTRAINT "teamMember_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;

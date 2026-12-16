ALTER TABLE "user" ADD COLUMN "role" text CONSTRAINT "user_role_encoded" CHECK ("role" IS NULL OR typeof("role") = 'text');
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banned" integer DEFAULT 0 CONSTRAINT "user_banned_encoded" CHECK ("banned" IS NULL OR (typeof("banned") = 'integer' AND "banned" IN (0, 1)));
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banReason" text CONSTRAINT "user_banReason_encoded" CHECK ("banReason" IS NULL OR typeof("banReason") = 'text');
--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "banExpires" date CONSTRAINT "user_banExpires_encoded" CHECK ("banExpires" IS NULL OR typeof("banExpires") = 'text');
--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "impersonatedBy" text CONSTRAINT "session_impersonatedBy_encoded" CHECK ("impersonatedBy" IS NULL OR typeof("impersonatedBy") = 'text');
--> statement-breakpoint
CREATE TABLE "operatorActivity" (
  "id" text not null primary key,
  "operatorId" text not null,
  "operatorName" text not null,
  "memberId" text not null,
  "memberName" text not null,
  "action" text not null,
  "createdAt" date not null,
  CONSTRAINT "operatorActivity_id_encoded" CHECK ((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "operatorActivity_operatorId_encoded" CHECK (typeof("operatorId") = 'text'),
  CONSTRAINT "operatorActivity_operatorName_encoded" CHECK (typeof("operatorName") = 'text'),
  CONSTRAINT "operatorActivity_memberId_encoded" CHECK (typeof("memberId") = 'text'),
  CONSTRAINT "operatorActivity_memberName_encoded" CHECK (typeof("memberName") = 'text'),
  CONSTRAINT "operatorActivity_action_encoded" CHECK (typeof("action") = 'text'),
  CONSTRAINT "operatorActivity_createdAt_encoded" CHECK ((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt")))
);
--> statement-breakpoint
CREATE INDEX "operatorActivity_member_created_idx" ON "operatorActivity" ("memberId", "createdAt");

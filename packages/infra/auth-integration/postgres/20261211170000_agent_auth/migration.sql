CREATE TABLE "agent" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"userId" text,
	"hostId" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"mode" text DEFAULT 'delegated' NOT NULL,
	"publicKey" text NOT NULL,
	"kid" text,
	"jwksUrl" text,
	"lastUsedAt" timestamp,
	"activatedAt" timestamp,
	"expiresAt" timestamp,
	"metadata" text,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL
);

--> statement-breakpoint
CREATE TABLE "agentCapabilityGrant" (
	"id" text PRIMARY KEY,
	"agentId" text NOT NULL,
	"capability" text NOT NULL,
	"deniedBy" text,
	"grantedBy" text,
	"expiresAt" timestamp,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"reason" text,
	"constraints" text
);

--> statement-breakpoint
CREATE TABLE "agentHost" (
	"id" text PRIMARY KEY,
	"name" text,
	"userId" text,
	"defaultCapabilities" text,
	"publicKey" text,
	"kid" text,
	"jwksUrl" text,
	"enrollmentTokenHash" text,
	"enrollmentTokenExpiresAt" timestamp,
	"status" text DEFAULT 'active' NOT NULL,
	"activatedAt" timestamp,
	"expiresAt" timestamp,
	"lastUsedAt" timestamp,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL
);

--> statement-breakpoint
CREATE TABLE "approvalRequest" (
	"id" text PRIMARY KEY,
	"method" text NOT NULL,
	"agentId" text,
	"hostId" text,
	"userId" text,
	"capabilities" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"userCodeHash" text,
	"loginHint" text,
	"bindingMessage" text,
	"clientNotificationToken" text,
	"clientNotificationEndpoint" text,
	"deliveryMode" text,
	"interval" integer NOT NULL,
	"lastPolledAt" timestamp,
	"expiresAt" timestamp NOT NULL,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL
);

--> statement-breakpoint
CREATE INDEX "agent_userId_idx" ON "agent" ("userId");
--> statement-breakpoint
CREATE INDEX "agent_hostId_idx" ON "agent" ("hostId");
--> statement-breakpoint
CREATE INDEX "agent_status_idx" ON "agent" ("status");
--> statement-breakpoint
CREATE INDEX "agent_kid_idx" ON "agent" ("kid");
--> statement-breakpoint
CREATE INDEX "agentCapabilityGrant_agentId_idx" ON "agentCapabilityGrant" ("agentId");
--> statement-breakpoint
CREATE INDEX "agentCapabilityGrant_capability_idx" ON "agentCapabilityGrant" ("capability");
--> statement-breakpoint
CREATE INDEX "agentCapabilityGrant_grantedBy_idx" ON "agentCapabilityGrant" ("grantedBy");
--> statement-breakpoint
CREATE INDEX "agentCapabilityGrant_status_idx" ON "agentCapabilityGrant" ("status");
--> statement-breakpoint
CREATE INDEX "agentHost_userId_idx" ON "agentHost" ("userId");
--> statement-breakpoint
CREATE INDEX "agentHost_kid_idx" ON "agentHost" ("kid");
--> statement-breakpoint
CREATE INDEX "agentHost_enrollmentTokenHash_idx" ON "agentHost" ("enrollmentTokenHash");
--> statement-breakpoint
CREATE INDEX "agentHost_status_idx" ON "agentHost" ("status");
--> statement-breakpoint
CREATE INDEX "approvalRequest_agentId_idx" ON "approvalRequest" ("agentId");
--> statement-breakpoint
CREATE INDEX "approvalRequest_hostId_idx" ON "approvalRequest" ("hostId");
--> statement-breakpoint
CREATE INDEX "approvalRequest_userId_idx" ON "approvalRequest" ("userId");
--> statement-breakpoint
CREATE INDEX "approvalRequest_status_idx" ON "approvalRequest" ("status");
--> statement-breakpoint
ALTER TABLE "agent" ADD CONSTRAINT "agent_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "agent" ADD CONSTRAINT "agent_hostId_agentHost_id_fkey" FOREIGN KEY ("hostId") REFERENCES "agentHost"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "agentCapabilityGrant" ADD CONSTRAINT "agentCapabilityGrant_agentId_agent_id_fkey" FOREIGN KEY ("agentId") REFERENCES "agent"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "agentCapabilityGrant" ADD CONSTRAINT "agentCapabilityGrant_deniedBy_user_id_fkey" FOREIGN KEY ("deniedBy") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "agentCapabilityGrant" ADD CONSTRAINT "agentCapabilityGrant_grantedBy_user_id_fkey" FOREIGN KEY ("grantedBy") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "agentHost" ADD CONSTRAINT "agentHost_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "approvalRequest" ADD CONSTRAINT "approvalRequest_agentId_agent_id_fkey" FOREIGN KEY ("agentId") REFERENCES "agent"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "approvalRequest" ADD CONSTRAINT "approvalRequest_hostId_agentHost_id_fkey" FOREIGN KEY ("hostId") REFERENCES "agentHost"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "approvalRequest" ADD CONSTRAINT "approvalRequest_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;

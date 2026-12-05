CREATE TABLE "account" (
	"id" text PRIMARY KEY,
	"accountId" text NOT NULL,
	"providerId" text NOT NULL,
	"userId" text NOT NULL,
	"accessToken" text,
	"refreshToken" text,
	"idToken" text,
	"accessTokenExpiresAt" timestamp,
	"refreshTokenExpiresAt" timestamp,
	"scope" text,
	"password" text,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL
);

--> statement-breakpoint
CREATE TABLE "invitation" (
	"id" text PRIMARY KEY,
	"organizationId" text NOT NULL,
	"email" text NOT NULL,
	"role" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"expiresAt" timestamp NOT NULL,
	"createdAt" timestamp NOT NULL,
	"inviterId" text NOT NULL
);

--> statement-breakpoint
CREATE TABLE "member" (
	"id" text PRIMARY KEY,
	"organizationId" text NOT NULL,
	"userId" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"createdAt" timestamp NOT NULL,
	"name" text
);

--> statement-breakpoint
CREATE TABLE "organization" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"slug" text NOT NULL UNIQUE,
	"logo" text,
	"createdAt" timestamp NOT NULL,
	"metadata" text,
	"defaultLanguage" text
);

--> statement-breakpoint
CREATE TABLE "rateLimit" (
	"id" text PRIMARY KEY,
	"key" text NOT NULL UNIQUE,
	"count" integer NOT NULL,
	"lastRequest" bigint NOT NULL
);

--> statement-breakpoint
CREATE TABLE "scimConnectionBinding" (
	"id" text PRIMARY KEY,
	"connectionId" text NOT NULL,
	"connectionKey" text NOT NULL UNIQUE,
	"provisioningDomainId" text NOT NULL,
	"createdAt" timestamp NOT NULL,
	"decommissionedAt" timestamp,
	"decommissionStatus" text DEFAULT 'active' NOT NULL,
	"decommissionCursorUserId" text,
	"decommissionReconciledUserCount" integer DEFAULT 0 NOT NULL,
	"decommissionBatchCount" integer DEFAULT 0 NOT NULL,
	"decommissionRevision" integer DEFAULT 0 NOT NULL,
	"decommissionCompletedAt" timestamp,
	"decommissionLeaseId" text,
	"decommissionLeaseExpiresAt" timestamp
);

--> statement-breakpoint
CREATE TABLE "scimGroup" (
	"id" text PRIMARY KEY,
	"connectionId" text NOT NULL,
	"provisioningDomainId" text NOT NULL,
	"revision" integer DEFAULT 0 NOT NULL,
	"displayName" text NOT NULL,
	"displayNameKey" text NOT NULL UNIQUE,
	"externalId" text,
	"externalIdKey" text UNIQUE,
	"orderKey" text NOT NULL UNIQUE,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL
);

--> statement-breakpoint
CREATE TABLE "scimGroupMember" (
	"id" text PRIMARY KEY,
	"connectionId" text NOT NULL,
	"groupId" text NOT NULL,
	"scimUserId" text NOT NULL,
	"membershipKey" text NOT NULL UNIQUE,
	"createdAt" timestamp NOT NULL
);

--> statement-breakpoint
CREATE TABLE "scimIdentityTombstone" (
	"id" text PRIMARY KEY,
	"connectionId" text NOT NULL,
	"provisioningDomainId" text NOT NULL,
	"externalId" text NOT NULL,
	"externalIdKey" text NOT NULL UNIQUE,
	"userId" text NOT NULL,
	"profile" text NOT NULL,
	"deletedAt" timestamp NOT NULL
);

--> statement-breakpoint
CREATE TABLE "scimProjectionGrant" (
	"id" text PRIMARY KEY,
	"connectionId" text NOT NULL,
	"provisioningDomainId" text NOT NULL,
	"scimUserId" text NOT NULL,
	"userId" text NOT NULL,
	"sourceKind" text NOT NULL,
	"sourceId" text NOT NULL,
	"sourceValue" text,
	"role" text NOT NULL,
	"grantKey" text NOT NULL UNIQUE,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL
);

--> statement-breakpoint
CREATE TABLE "scimSubject" (
	"id" text PRIMARY KEY,
	"userId" text NOT NULL UNIQUE,
	"profileSourceId" text,
	"revision" integer NOT NULL,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL
);

--> statement-breakpoint
CREATE TABLE "scimUser" (
	"id" text PRIMARY KEY,
	"connectionId" text NOT NULL,
	"provisioningDomainId" text NOT NULL,
	"userId" text NOT NULL,
	"connectionUserKey" text NOT NULL UNIQUE,
	"userName" text NOT NULL,
	"userNameKey" text NOT NULL UNIQUE,
	"primaryEmail" text NOT NULL,
	"workEmailValueIndex" text NOT NULL,
	"emailValueIndex" text NOT NULL,
	"displayName" text NOT NULL,
	"formattedName" text NOT NULL,
	"givenName" text,
	"familyName" text,
	"serializedEmails" text NOT NULL,
	"serializedAttributes" text,
	"externalId" text,
	"externalIdKey" text UNIQUE,
	"active" boolean NOT NULL,
	"orderKey" text NOT NULL UNIQUE,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL
);

--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY,
	"expiresAt" timestamp NOT NULL,
	"token" text NOT NULL UNIQUE,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL,
	"ipAddress" text,
	"userAgent" text,
	"userId" text NOT NULL,
	"activeOrganizationId" text
);

--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY,
	"name" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"emailVerified" boolean DEFAULT false NOT NULL,
	"image" text,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL,
	"language" text,
	"timeZone" text
);

--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expiresAt" timestamp NOT NULL,
	"createdAt" timestamp NOT NULL,
	"updatedAt" timestamp NOT NULL
);

--> statement-breakpoint
CREATE TABLE "directoryLink" (
	"id" text PRIMARY KEY,
	"connectionId" text NOT NULL,
	"organizationId" text NOT NULL,
	"externalId" text NOT NULL,
	"userId" text NOT NULL,
	"memberId" text NOT NULL,
	"actorId" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"desiredRole" text,
	"revision" integer NOT NULL,
	"applied" integer NOT NULL
);

--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" ("userId");
--> statement-breakpoint
CREATE INDEX "invitation_organizationId_idx" ON "invitation" ("organizationId");
--> statement-breakpoint
CREATE INDEX "invitation_email_idx" ON "invitation" ("email");
--> statement-breakpoint
CREATE INDEX "member_organizationId_idx" ON "member" ("organizationId");
--> statement-breakpoint
CREATE INDEX "member_userId_idx" ON "member" ("userId");
--> statement-breakpoint
CREATE UNIQUE INDEX "organization_slug_uidx" ON "organization" ("slug");
--> statement-breakpoint
CREATE INDEX "scimConnectionBinding_connectionId_idx" ON "scimConnectionBinding" ("connectionId");
--> statement-breakpoint
CREATE INDEX "scimGroup_connectionId_idx" ON "scimGroup" ("connectionId");
--> statement-breakpoint
CREATE INDEX "scimGroup_provisioningDomainId_idx" ON "scimGroup" ("provisioningDomainId");
--> statement-breakpoint
CREATE INDEX "scimGroupMember_connectionId_idx" ON "scimGroupMember" ("connectionId");
--> statement-breakpoint
CREATE INDEX "scimGroupMember_groupId_idx" ON "scimGroupMember" ("groupId");
--> statement-breakpoint
CREATE INDEX "scimGroupMember_scimUserId_idx" ON "scimGroupMember" ("scimUserId");
--> statement-breakpoint
CREATE INDEX "scimIdentityTombstone_connectionId_idx" ON "scimIdentityTombstone" ("connectionId");
--> statement-breakpoint
CREATE INDEX "scimIdentityTombstone_provisioningDomainId_idx" ON "scimIdentityTombstone" ("provisioningDomainId");
--> statement-breakpoint
CREATE INDEX "scimIdentityTombstone_userId_idx" ON "scimIdentityTombstone" ("userId");
--> statement-breakpoint
CREATE INDEX "scimProjectionGrant_connectionId_idx" ON "scimProjectionGrant" ("connectionId");
--> statement-breakpoint
CREATE INDEX "scimProjectionGrant_provisioningDomainId_idx" ON "scimProjectionGrant" ("provisioningDomainId");
--> statement-breakpoint
CREATE INDEX "scimProjectionGrant_scimUserId_idx" ON "scimProjectionGrant" ("scimUserId");
--> statement-breakpoint
CREATE INDEX "scimProjectionGrant_userId_idx" ON "scimProjectionGrant" ("userId");
--> statement-breakpoint
CREATE INDEX "scimSubject_profileSourceId_idx" ON "scimSubject" ("profileSourceId");
--> statement-breakpoint
CREATE INDEX "scimUser_connectionId_idx" ON "scimUser" ("connectionId");
--> statement-breakpoint
CREATE INDEX "scimUser_provisioningDomainId_idx" ON "scimUser" ("provisioningDomainId");
--> statement-breakpoint
CREATE INDEX "scimUser_userId_idx" ON "scimUser" ("userId");
--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" ("userId");
--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" ("identifier");
--> statement-breakpoint
CREATE UNIQUE INDEX "directory_subject" ON "directoryLink" ("connectionId","organizationId","externalId");
--> statement-breakpoint
CREATE UNIQUE INDEX "directory_user" ON "directoryLink" ("organizationId","userId");
--> statement-breakpoint
CREATE UNIQUE INDEX "directory_member" ON "directoryLink" ("organizationId","memberId");
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organizationId_organization_id_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviterId_user_id_fkey" FOREIGN KEY ("inviterId") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_organizationId_organization_id_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "scimGroupMember" ADD CONSTRAINT "scimGroupMember_groupId_scimGroup_id_fkey" FOREIGN KEY ("groupId") REFERENCES "scimGroup"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "scimGroupMember" ADD CONSTRAINT "scimGroupMember_scimUserId_scimUser_id_fkey" FOREIGN KEY ("scimUserId") REFERENCES "scimUser"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "scimIdentityTombstone" ADD CONSTRAINT "scimIdentityTombstone_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "scimProjectionGrant" ADD CONSTRAINT "scimProjectionGrant_scimUserId_scimUser_id_fkey" FOREIGN KEY ("scimUserId") REFERENCES "scimUser"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "scimProjectionGrant" ADD CONSTRAINT "scimProjectionGrant_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "scimSubject" ADD CONSTRAINT "scimSubject_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "scimUser" ADD CONSTRAINT "scimUser_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;
--> statement-breakpoint
CREATE OR REPLACE VIEW "directorySession" AS SELECT s.* FROM session s
  WHERE EXISTS (SELECT 1 FROM "directoryLink" d WHERE d."userId"=s."userId"
    AND d."organizationId"=s."activeOrganizationId" AND NOT d.active)
  WITH LOCAL CHECK OPTION;

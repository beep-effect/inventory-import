-- Rebuild the eight Better Auth tables in one migration. Preserve every column and rowid.
-- Save the cascade children before dropping their parents. References from other tables
-- use NO ACTION and resolve again when the parents are restored in this batch.
PRAGMA defer_foreign_keys = true;

CREATE TABLE "rateLimit_saved" AS SELECT rowid AS savedRowid, "id", "key", "count", "lastRequest" FROM "rateLimit";

CREATE TABLE "invitation_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "email", "role", "status", "expiresAt", "createdAt", "inviterId" FROM "invitation";

CREATE TABLE "verification_saved" AS SELECT rowid AS savedRowid, "id", "identifier", "value", "expiresAt", "createdAt", "updatedAt" FROM "verification";

CREATE TABLE "session_saved" AS SELECT rowid AS savedRowid, "id", "expiresAt", "token", "createdAt", "updatedAt", "ipAddress", "userAgent", "userId", "activeOrganizationId" FROM "session";

CREATE TABLE "account_saved" AS SELECT rowid AS savedRowid, "id", "accountId", "providerId", "userId", "accessToken", "refreshToken", "idToken", "accessTokenExpiresAt", "refreshTokenExpiresAt", "scope", "password", "createdAt", "updatedAt" FROM "account";

CREATE TABLE "member_saved" AS SELECT rowid AS savedRowid, "id", "organizationId", "userId", "name", "role", "createdAt", "removedAt" FROM "member";

CREATE TABLE "organization_saved" AS SELECT rowid AS savedRowid, "id", "name", "slug", "logo", "createdAt", "metadata", "defaultLanguage" FROM "organization";

CREATE TABLE "user_saved" AS SELECT rowid AS savedRowid, "id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt", "language", "timeZone" FROM "user";

DROP TABLE "rateLimit";

DROP TABLE "invitation";

DROP TABLE "verification";

DROP TABLE "session";

DROP TABLE "account";

DROP TABLE "member";

DROP TABLE "organization";

DROP TABLE "user";

CREATE TABLE "user" (
  "id" text not null primary key,
  "name" text not null,
  "email" text not null unique,
  "emailVerified" integer not null,
  "image" text,
  "createdAt" date not null,
  "updatedAt" date not null,
  "language" text,
  "timeZone" text,
  CONSTRAINT "user_id_encoded" CHECK ((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "user_name_encoded" CHECK (typeof("name") = 'text'),
  CONSTRAINT "user_email_encoded" CHECK ((typeof("email") = 'text') AND ("email" IS NULL OR ("email" = lower("email") COLLATE BINARY))),
  CONSTRAINT "user_emailVerified_encoded" CHECK (typeof("emailVerified") = 'integer' AND "emailVerified" IN (0, 1)),
  CONSTRAINT "user_image_encoded" CHECK ("image" IS NULL OR typeof("image") = 'text'),
  CONSTRAINT "user_createdAt_encoded" CHECK ((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"))),
  CONSTRAINT "user_updatedAt_encoded" CHECK ((typeof("updatedAt") = 'text') AND ("updatedAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt"))),
  CONSTRAINT "user_language_encoded" CHECK ("language" IS NULL OR typeof("language") = 'text'),
  CONSTRAINT "user_timeZone_encoded" CHECK ("timeZone" IS NULL OR typeof("timeZone") = 'text')
);

INSERT INTO "user" (rowid, "id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt", "language", "timeZone")
SELECT savedRowid, "id", "name", "email", "emailVerified", "image", "createdAt", "updatedAt", "language", "timeZone" FROM "user_saved";

CREATE INDEX user_email_lower_idx ON "user" (lower(email));

DROP TABLE "user_saved";

CREATE TABLE "organization" (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  logo TEXT,
  createdAt DATE NOT NULL,
  metadata TEXT
,
  "defaultLanguage" text,
  CONSTRAINT "organization_id_encoded" CHECK ((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "organization_name_encoded" CHECK (typeof("name") = 'text'),
  CONSTRAINT "organization_slug_encoded" CHECK (typeof("slug") = 'text'),
  CONSTRAINT "organization_logo_encoded" CHECK ("logo" IS NULL OR typeof("logo") = 'text'),
  CONSTRAINT "organization_createdAt_encoded" CHECK ((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"))),
  CONSTRAINT "organization_metadata_encoded" CHECK ("metadata" IS NULL OR typeof("metadata") = 'text'),
  CONSTRAINT "organization_defaultLanguage_encoded" CHECK ("defaultLanguage" IS NULL OR typeof("defaultLanguage") = 'text')
);

INSERT INTO "organization" (rowid, "id", "name", "slug", "logo", "createdAt", "metadata", "defaultLanguage")
SELECT savedRowid, "id", "name", "slug", "logo", "createdAt", "metadata", "defaultLanguage" FROM "organization_saved";

CREATE UNIQUE INDEX organization_slug_uidx ON organization (slug);

DROP TABLE "organization_saved";

CREATE TABLE "member" (
  id TEXT NOT NULL PRIMARY KEY,
  organizationId TEXT NOT NULL REFERENCES organization (id),
  userId TEXT REFERENCES "user" (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  createdAt DATE NOT NULL,
  removedAt TEXT,
  UNIQUE (organizationId, id),
  CONSTRAINT "member_id_encoded" CHECK ((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "member_organizationId_encoded" CHECK ((typeof("organizationId") = 'text') AND ("organizationId" IS NULL OR (length("organizationId") BETWEEN 1 AND 64 AND instr("organizationId", char(0)) = 0 AND "organizationId" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "member_userId_encoded" CHECK (("userId" IS NULL OR typeof("userId") = 'text') AND ("userId" IS NULL OR (length("userId") BETWEEN 1 AND 64 AND instr("userId", char(0)) = 0 AND "userId" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "member_name_encoded" CHECK (typeof("name") = 'text'),
  CONSTRAINT "member_role_encoded" CHECK ((typeof("role") = 'text' AND "role" IN ('viewer', 'editor', 'admin')) AND ("role" IN ('admin', 'editor', 'viewer'))),
  CONSTRAINT "member_createdAt_encoded" CHECK ((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"))),
  CONSTRAINT "member_removedAt_encoded" CHECK (("removedAt" IS NULL OR typeof("removedAt") = 'text') AND ("removedAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "removedAt", '+0 days') IS "removedAt")))
);

INSERT INTO "member" (rowid, "id", "organizationId", "userId", "name", "role", "createdAt", "removedAt")
SELECT savedRowid, "id", "organizationId", "userId", "name", "role", "createdAt", "removedAt" FROM "member_saved";

CREATE UNIQUE INDEX member_organizationId_userId_uidx ON member (organizationId, userId);

CREATE INDEX `member_userId_createdAt_idx` ON `member` (`userId`,`createdAt`);

CREATE INDEX member_userId_idx ON member (userId);

DROP TABLE "member_saved";

CREATE TABLE "account" (
  "id" text not null primary key,
  "accountId" text not null,
  "providerId" text not null,
  "userId" text not null references "user" ("id") on delete cascade,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" date,
  "refreshTokenExpiresAt" date,
  "scope" text,
  "password" text,
  "createdAt" date not null,
  "updatedAt" date not null,
  CONSTRAINT "account_id_encoded" CHECK ((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "account_accountId_encoded" CHECK (typeof("accountId") = 'text'),
  CONSTRAINT "account_providerId_encoded" CHECK (typeof("providerId") = 'text'),
  CONSTRAINT "account_userId_encoded" CHECK ((typeof("userId") = 'text') AND ("userId" IS NULL OR (length("userId") BETWEEN 1 AND 64 AND instr("userId", char(0)) = 0 AND "userId" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "account_accessToken_encoded" CHECK ("accessToken" IS NULL OR typeof("accessToken") = 'text'),
  CONSTRAINT "account_refreshToken_encoded" CHECK ("refreshToken" IS NULL OR typeof("refreshToken") = 'text'),
  CONSTRAINT "account_idToken_encoded" CHECK ("idToken" IS NULL OR typeof("idToken") = 'text'),
  CONSTRAINT "account_accessTokenExpiresAt_encoded" CHECK (("accessTokenExpiresAt" IS NULL OR typeof("accessTokenExpiresAt") = 'text') AND ("accessTokenExpiresAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "accessTokenExpiresAt", '+0 days') IS "accessTokenExpiresAt"))),
  CONSTRAINT "account_refreshTokenExpiresAt_encoded" CHECK (("refreshTokenExpiresAt" IS NULL OR typeof("refreshTokenExpiresAt") = 'text') AND ("refreshTokenExpiresAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "refreshTokenExpiresAt", '+0 days') IS "refreshTokenExpiresAt"))),
  CONSTRAINT "account_scope_encoded" CHECK ("scope" IS NULL OR typeof("scope") = 'text'),
  CONSTRAINT "account_password_encoded" CHECK ("password" IS NULL OR typeof("password") = 'text'),
  CONSTRAINT "account_createdAt_encoded" CHECK ((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"))),
  CONSTRAINT "account_updatedAt_encoded" CHECK ((typeof("updatedAt") = 'text') AND ("updatedAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt")))
);

INSERT INTO "account" (rowid, "id", "accountId", "providerId", "userId", "accessToken", "refreshToken", "idToken", "accessTokenExpiresAt", "refreshTokenExpiresAt", "scope", "password", "createdAt", "updatedAt")
SELECT savedRowid, "id", "accountId", "providerId", "userId", "accessToken", "refreshToken", "idToken", "accessTokenExpiresAt", "refreshTokenExpiresAt", "scope", "password", "createdAt", "updatedAt" FROM "account_saved";

CREATE INDEX "account_userId_idx" on "account" ("userId");

DROP TABLE "account_saved";

CREATE TABLE "session" (
  "id" text not null primary key,
  "expiresAt" date not null,
  "token" text not null unique,
  "createdAt" date not null,
  "updatedAt" date not null,
  "ipAddress" text,
  "userAgent" text,
  "userId" text not null references "user" ("id") on delete cascade,
  "activeOrganizationId" text,
  CONSTRAINT "session_id_encoded" CHECK ((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "session_expiresAt_encoded" CHECK ((typeof("expiresAt") = 'text') AND ("expiresAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "expiresAt", '+0 days') IS "expiresAt")) AND ("expiresAt" IS NULL OR ("expiresAt" > "createdAt"))),
  CONSTRAINT "session_token_encoded" CHECK (typeof("token") = 'text'),
  CONSTRAINT "session_createdAt_encoded" CHECK ((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"))),
  CONSTRAINT "session_updatedAt_encoded" CHECK ((typeof("updatedAt") = 'text') AND ("updatedAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt"))),
  CONSTRAINT "session_ipAddress_encoded" CHECK ("ipAddress" IS NULL OR typeof("ipAddress") = 'text'),
  CONSTRAINT "session_userAgent_encoded" CHECK ("userAgent" IS NULL OR typeof("userAgent") = 'text'),
  CONSTRAINT "session_userId_encoded" CHECK ((typeof("userId") = 'text') AND ("userId" IS NULL OR (length("userId") BETWEEN 1 AND 64 AND instr("userId", char(0)) = 0 AND "userId" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "session_activeOrganizationId_encoded" CHECK (("activeOrganizationId" IS NULL OR typeof("activeOrganizationId") = 'text') AND ("activeOrganizationId" IS NULL OR (length("activeOrganizationId") BETWEEN 1 AND 64 AND instr("activeOrganizationId", char(0)) = 0 AND "activeOrganizationId" NOT GLOB '*[^A-Za-z0-9_-]*')))
);

INSERT INTO "session" (rowid, "id", "expiresAt", "token", "createdAt", "updatedAt", "ipAddress", "userAgent", "userId", "activeOrganizationId")
SELECT savedRowid, "id", "expiresAt", "token", "createdAt", "updatedAt", "ipAddress", "userAgent", "userId", "activeOrganizationId" FROM "session_saved";

CREATE INDEX "session_userId_idx" on "session" ("userId");

DROP TABLE "session_saved";

CREATE TABLE "verification" (
  "id" text not null primary key,
  "identifier" text not null,
  "value" text not null,
  "expiresAt" date not null,
  "createdAt" date not null,
  "updatedAt" date not null,
  CONSTRAINT "verification_id_encoded" CHECK ((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "verification_identifier_encoded" CHECK (typeof("identifier") = 'text'),
  CONSTRAINT "verification_value_encoded" CHECK (typeof("value") = 'text'),
  CONSTRAINT "verification_expiresAt_encoded" CHECK ((typeof("expiresAt") = 'text') AND ("expiresAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "expiresAt", '+0 days') IS "expiresAt")) AND ("expiresAt" IS NULL OR ("expiresAt" > "createdAt"))),
  CONSTRAINT "verification_createdAt_encoded" CHECK ((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"))),
  CONSTRAINT "verification_updatedAt_encoded" CHECK ((typeof("updatedAt") = 'text') AND ("updatedAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "updatedAt", '+0 days') IS "updatedAt")))
);

INSERT INTO "verification" (rowid, "id", "identifier", "value", "expiresAt", "createdAt", "updatedAt")
SELECT savedRowid, "id", "identifier", "value", "expiresAt", "createdAt", "updatedAt" FROM "verification_saved";

CREATE INDEX "verification_identifier_idx" on "verification" ("identifier");

DROP TABLE "verification_saved";

CREATE TABLE "invitation" (
  "id" text not null primary key,
  "organizationId" text not null references "organization" ("id") on delete cascade,
  "email" text not null,
  "role" text,
  "status" text not null,
  "expiresAt" date not null,
  "createdAt" date not null,
  "inviterId" text not null references "user" ("id") on delete cascade,
  CONSTRAINT "invitation_id_encoded" CHECK ((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "invitation_organizationId_encoded" CHECK ((typeof("organizationId") = 'text') AND ("organizationId" IS NULL OR (length("organizationId") BETWEEN 1 AND 64 AND instr("organizationId", char(0)) = 0 AND "organizationId" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "invitation_email_encoded" CHECK ((typeof("email") = 'text') AND ("email" IS NULL OR ("email" = lower("email") COLLATE BINARY))),
  CONSTRAINT "invitation_role_encoded" CHECK ("role" IS NULL OR typeof("role") = 'text'),
  CONSTRAINT "invitation_status_encoded" CHECK ((typeof("status") = 'text') AND ("status" IS NULL OR ("status" IN ('pending','accepted','rejected','canceled')))),
  CONSTRAINT "invitation_expiresAt_encoded" CHECK ((typeof("expiresAt") = 'text') AND ("expiresAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "expiresAt", '+0 days') IS "expiresAt")) AND ("expiresAt" IS NULL OR ("expiresAt" > "createdAt"))),
  CONSTRAINT "invitation_createdAt_encoded" CHECK ((typeof("createdAt") = 'text') AND ("createdAt" IS NULL OR (strftime('%Y-%m-%dT%H:%M:%fZ', "createdAt", '+0 days') IS "createdAt"))),
  CONSTRAINT "invitation_inviterId_encoded" CHECK ((typeof("inviterId") = 'text') AND ("inviterId" IS NULL OR (length("inviterId") BETWEEN 1 AND 64 AND instr("inviterId", char(0)) = 0 AND "inviterId" NOT GLOB '*[^A-Za-z0-9_-]*')))
);

INSERT INTO "invitation" (rowid, "id", "organizationId", "email", "role", "status", "expiresAt", "createdAt", "inviterId")
SELECT savedRowid, "id", "organizationId", "email", "role", "status", "expiresAt", "createdAt", "inviterId" FROM "invitation_saved";

CREATE INDEX "invitation_email_idx" on "invitation" ("email");

CREATE INDEX "invitation_organizationId_idx" on "invitation" ("organizationId");

DROP TABLE "invitation_saved";

CREATE TABLE "rateLimit" (
  "id" text not null primary key,
  "key" text not null unique,
  "count" integer not null,
  "lastRequest" bigint not null,
  CONSTRAINT "rateLimit_id_encoded" CHECK ((typeof("id") = 'text') AND ("id" IS NULL OR (length("id") BETWEEN 1 AND 64 AND instr("id", char(0)) = 0 AND "id" NOT GLOB '*[^A-Za-z0-9_-]*'))),
  CONSTRAINT "rateLimit_key_encoded" CHECK (typeof("key") = 'text'),
  CONSTRAINT "rateLimit_count_encoded" CHECK (typeof("count") = 'integer' AND "count" >= 0),
  CONSTRAINT "rateLimit_lastRequest_encoded" CHECK (typeof("lastRequest") = 'integer')
);

INSERT INTO "rateLimit" (rowid, "id", "key", "count", "lastRequest")
SELECT savedRowid, "id", "key", "count", "lastRequest" FROM "rateLimit_saved";

DROP TABLE "rateLimit_saved";

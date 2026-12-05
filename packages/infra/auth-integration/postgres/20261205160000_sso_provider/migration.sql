CREATE TABLE "ssoProvider" (
  "id" text PRIMARY KEY NOT NULL,
  "issuer" text NOT NULL,
  "oidcConfig" text,
  "samlConfig" text,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "providerId" text NOT NULL UNIQUE,
  "organizationId" text,
  "domain" text NOT NULL,
  "domainVerified" boolean
);

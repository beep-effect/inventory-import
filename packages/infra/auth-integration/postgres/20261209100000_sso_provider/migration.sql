CREATE TABLE "ssoProvider" (
	"id" text PRIMARY KEY,
	"issuer" text NOT NULL,
	"oidcConfig" text,
	"samlConfig" text,
	"userId" text NOT NULL,
	"providerId" text NOT NULL UNIQUE,
	"organizationId" text,
	"domain" text NOT NULL,
	"domainVerified" boolean
);

--> statement-breakpoint
ALTER TABLE "ssoProvider" ADD CONSTRAINT "ssoProvider_userId_user_id_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE;

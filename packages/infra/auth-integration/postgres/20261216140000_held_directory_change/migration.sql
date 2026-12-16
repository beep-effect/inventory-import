CREATE TABLE "heldDirectoryChange" (
	"organizationId" text NOT NULL,
	"linkId" text NOT NULL,
	"revision" integer NOT NULL,
	"payload" text NOT NULL,
	"state" text DEFAULT 'Held' NOT NULL,
	CONSTRAINT "heldDirectoryChange_pkey" PRIMARY KEY("organizationId","linkId","revision")
);

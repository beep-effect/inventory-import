CREATE TABLE "heldDirectoryChange" (
	"organizationId" text,
	"linkId" text,
	"revision" integer,
	"payload" text NOT NULL,
	"state" text DEFAULT 'Held' NOT NULL,
	CONSTRAINT "heldDirectoryChange_pkey" PRIMARY KEY("organizationId","linkId","revision")
);

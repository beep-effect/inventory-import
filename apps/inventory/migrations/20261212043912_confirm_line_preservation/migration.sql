-- Add nullable activity.pressId (indexed by (organizationId, pressId)) and importBatch.confirmedOperator.
-- Both columns default to NULL with no backfill so existing rows remain untouched.
ALTER TABLE "activity" ADD COLUMN "pressId" text CONSTRAINT "activity_pressId_encoded" CHECK ("pressId" IS NULL OR (typeof("pressId") = 'text' AND "pressId" <> ''));
--> statement-breakpoint
CREATE INDEX "activity_org_press" ON "activity" ("organizationId", "pressId");
--> statement-breakpoint
ALTER TABLE "importBatch" ADD COLUMN "confirmedOperator" text CONSTRAINT "importBatch_confirmedOperator_encoded" CHECK ("confirmedOperator" IS NULL OR (typeof("confirmedOperator") = 'text' AND "confirmedOperator" <> '' AND length("confirmedOperator") <= 200));

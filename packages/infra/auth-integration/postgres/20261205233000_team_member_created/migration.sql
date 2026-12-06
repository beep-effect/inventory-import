ALTER TABLE "teamMember" ALTER COLUMN "createdAt" SET NOT NULL;
--> statement-breakpoint
CREATE OR REPLACE VIEW "directorySession" AS SELECT s.* FROM session s
  WHERE EXISTS (SELECT 1 FROM "directoryLink" d WHERE d."userId"=s."userId"
    AND d."organizationId"=s."activeOrganizationId" AND NOT d.active)
  WITH LOCAL CHECK OPTION;

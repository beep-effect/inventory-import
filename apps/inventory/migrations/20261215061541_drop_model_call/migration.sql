-- Drop the legacy modelCall table and its index. Nothing has written or read it since the day's allowance moved to
-- the Usage model's Allowance aggregate; the rows it still holds are not carried anywhere.
DROP INDEX IF EXISTS "modelCall_org";
--> statement-breakpoint
DROP TABLE IF EXISTS "modelCall";

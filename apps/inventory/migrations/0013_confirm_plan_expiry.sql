-- The sweep compares the exact staged generation, including when it retries a delete.
ALTER TABLE confirmPlan ADD COLUMN generation TEXT;
ALTER TABLE confirmPlan ADD COLUMN kept INTEGER NOT NULL DEFAULT 0 CHECK (kept IN (0, 1));
UPDATE confirmPlan SET generation = lower(hex(randomblob(16)));

-- A Worker from before this migration can still stage a plan during deployment.
CREATE TRIGGER confirmPlanGeneration
AFTER INSERT ON confirmPlan
WHEN NEW.generation IS NULL
BEGIN
  UPDATE confirmPlan SET generation = lower(hex(randomblob(16)))
  WHERE organizationId = NEW.organizationId AND commandId = NEW.commandId;
END;

-- An import's KeepAccepted reply saves future sweeps from asking about the same generation.
CREATE INDEX confirmPlanExpiry ON confirmPlan (stagedAt, organizationId, commandId) WHERE kept = 0;

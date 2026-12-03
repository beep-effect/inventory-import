-- First plan for a confirm command in an organization. The clock records when the first plan was staged.
-- The parts and their header land in one batch. Each part stays below D1's bound value limit.
CREATE TABLE confirmPlan (
  organizationId TEXT NOT NULL REFERENCES organization (id),
  commandId TEXT NOT NULL,
  importId TEXT NOT NULL,
  stagedAt INTEGER NOT NULL CHECK (stagedAt >= 0),
  seen INTEGER NOT NULL,
  shown TEXT NOT NULL,
  planAt INTEGER NOT NULL,
  digest TEXT NOT NULL,
  PRIMARY KEY (organizationId, commandId)
);

CREATE TABLE confirmPlanPiece (
  organizationId TEXT NOT NULL,
  commandId TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('rows', 'replacements')),
  position INTEGER NOT NULL CHECK (position >= 0),
  payload TEXT NOT NULL,
  PRIMARY KEY (organizationId, commandId, kind, position),
  FOREIGN KEY (organizationId, commandId) REFERENCES confirmPlan (organizationId, commandId)
    ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED
);

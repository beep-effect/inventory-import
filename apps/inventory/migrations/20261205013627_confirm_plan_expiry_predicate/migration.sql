-- The rebuild before this one re-created confirmPlanExpiry with a qualified predicate, which the declared index does
-- not read back. This writes it again as the earlier migrations did.
DROP INDEX confirmPlanExpiry;
CREATE INDEX confirmPlanExpiry ON confirmPlan (organizationId, stagedAt, commandId) WHERE kept = 0;

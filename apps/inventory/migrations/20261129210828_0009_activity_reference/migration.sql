-- The reference a person quotes for a confirm or a take-back that failed on our side: the trace id of the request
-- (goals/failures-said, step 6), 32 lowercase hex digits as the kernel's `TraceId` reads it. Only that line has one;
-- every line written before this column, and every other line, has none.
ALTER TABLE activity ADD COLUMN reference TEXT
  CHECK (reference IS NULL OR (length(reference) = 32 AND reference NOT GLOB '*[^0-9a-f]*'));

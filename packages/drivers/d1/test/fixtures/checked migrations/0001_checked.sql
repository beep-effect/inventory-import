-- A table whose checks are named as the tables standard names them (<table>_<column>_<rule>), one a type guard, and
-- one left unnamed, so a refused check can be read from D1's message. Its `at` and `lastAt` columns are declared as
-- Better Auth's are, `date` and `bigint`.
CREATE TABLE checked (
  id TEXT NOT NULL PRIMARY KEY CHECK (length(id) < 40),
  body TEXT NOT NULL CONSTRAINT checked_body_nonempty CHECK (length(body) > 0),
  count INTEGER NOT NULL DEFAULT 0 CONSTRAINT checked_count_count CHECK (typeof(count) = 'integer' AND count >= 0),
  at date,
  lastAt bigint
);

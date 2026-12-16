---
type: Decision
title: "A single task over the 8-minute ceiling is split into named tasks over disjoint sets of test files"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
options:
  - "Split by file lists"
  - "Record as exceptions"
  - "Shard with a count"
recommended: "Split by file lists"
answer: "Split by file lists"
decides: goals/ci-plan#4
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-09-the-search-of-the-model-stays-whole#the split of @inventory/catalog-domain#verify"
---

Answered 2026-12-09 by the orchestrating session, to which Benjamin delegated the night's decisions: "Split by file
lists", the option the build lane and the session that owns this goal both recommended.

Step 4 cuts the partitions whose work passes 8 minutes, in the partition table. Two single tasks stay over it after
those cuts, and a table cannot split one task: `@beep/repo-cli#test` (549 s forced) and
`@inventory/catalog-domain#verify` (730 to 770 s). These times are the build lane's reading of hosted logs and were
not checked independently; they are measured again after the change lands.

What was chosen, with its condition:

- Each of the two becomes two named turbo tasks, each over its own set of test files. Each half has its own cache
  key.
- The sets are folders or globs, never a hand-kept list of files alone: a test or a law fails when a test file of
  the package is in neither set or in both, so a new test is never left out without a word.
- No shard count and no runner label enters any cache key, as the goal's SPEC already requires.

Not chosen:

- **Record as exceptions.** The two jobs would stay at about 9 and 13 minutes and the SPEC's line "no job's work is
  over 8 minutes at p95" could not be met as written.
- **Shard with a count**, the way `SLOW_SHARD` splits the app's slow tests. It puts a count in the cache key, which
  the SPEC forbids.

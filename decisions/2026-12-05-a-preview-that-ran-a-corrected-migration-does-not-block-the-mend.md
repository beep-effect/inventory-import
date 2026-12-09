---
type: Decision
title: "A preview that ran a corrected migration does not block the mend"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Bypass with Preview red"
  - "Reset the preview database"
recommended: "Bypass with Preview red"
answer: "Bypass with Preview red"
---

# A preview that ran a corrected migration does not block the mend

**Question.** PR #1368's preview database already applied the first version of migration `20261205222405_oauth_column_checks`, the one whose parent-table rebuild cascaded deletes into OAuth and team rows. The corrected migration no longer matches that history, so the preview deploy fails with RewrittenMigrationHistoryError. Should #1368's bypass merge wait on Preview, or should the preview database be reset?

**Answer.** I chose Bypass with Preview red. The agent recommended the same.

**Rationale.** The migration never reached main or staging, so correcting it in place is right for every real environment. Only the PR's throwaway preview database disagrees, and it is removed when the pull request closes. Resetting it means deleting a database, which stays mine to approve, and buys nothing here.

**Reversal.** If a later preview of main fails the same way, reset that preview database with my approval, or add a forward migration.

---
type: Decision
title: "Keep the record of operator actions on accounts when an organization leaves"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Keep them and say so"
  - "Record the organization from now on"
  - "Delete for people left with none"
recommended: "Keep them and say so"
answer: "Keep them and say so"
supersedes:
  - "explorations/alchemy-domain/decisions/2026-12-15-an-organization-that-leaves-takes-everything-of-its-own#operator activity on sign-in accounts"
governs:
  - apps/inventory/cli/src/commands/Admin/Admin.command.ts
  - packages/access/host/src/AccessDeparture.adapter.ts
  - packages/access/host/src/TrialDeparture.adapter.ts
---

## What happens to the record of actions operators took on people's accounts?

Keep every operatorActivity line. Each names an operator, a person, an action and a time.
None names an organization. Removing the person's last membership tells us nothing about
which organization an action concerned. The operator sees why we keep these records when
confirming deletion and in the result. We cannot give a count for one organization.

The organization's own activity still goes. All other parts of the earlier decision stand.

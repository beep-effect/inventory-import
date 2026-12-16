---
type: Decision
title: "A command seeds preview and staging after a deploy"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
governs:
  - apps/inventory/cli/src/commands/Seeds/Seed.command.ts
  - apps/inventory/cli/src/commands/Seeds/SeedPeople.task.ts
options:
  - "A post-deploy command"
  - "No seeded organizations"
recommended: "A post-deploy command"
answer: "A post-deploy command"
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-15-the-seed-adds-people-as-each-organizations-first-admin#the operator sends AddMember for the seeded people"
---

Asked as move 6 (people) began.

**Question:** Preview and staging are seeded by D1 import files, which cannot send commands (`access-17`). Once members are
the model's facts, how are those stages seeded? Production is never seeded.

**Answer:** I chose a post-deploy command; the agent recommended the same. An `effect/cli` command signs in as the named
operator and sends `FoundOrganization` and `AddMember` after a deploy. Agents run it on preview and staging only. The
seeded organizations and people are the same as today.

**Why:**
- The journeys and the `verify-import` skill find the organizations they find today.
- Rejected, no seeded organizations: every journey would have to found one first.

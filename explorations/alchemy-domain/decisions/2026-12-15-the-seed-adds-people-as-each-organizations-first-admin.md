---
type: Decision
title: "The seed adds people as each organization's first admin"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
governs:
  - apps/inventory/cli/src/commands/Seeds/SeedPeople.task.ts
options:
  - "First admin adds"
  - "Operator-only command"
  - "Founding takes them all"
recommended: "First admin adds"
answer: "First admin adds"
supersedes:
  - "explorations/alchemy-domain/decisions/2026-12-15-a-command-seeds-preview-and-staging-after-a-deploy#the operator sends AddMember for the seeded people"
---

Asked as move 6's second slice (the member claim and `AddMember`) was designed.

**Question:** The seed command signs in as the named operator and sends `FoundOrganization` and `AddMember`
([the seed decision](2026-12-15-a-command-seeds-preview-and-staging-after-a-deploy.md)). `AddMember` is an admin's act:
it refuses every operator, as every other member act does. How does the seed add the people after founding?

**Answer:** I chose that the first admin adds them; the agent recommended the same. The seed founds each organization
as the operator, as before. It then signs in as that organization's first admin and adds the rest through
`POST /people`, the same handler the People page uses. The seeded organizations and people are the same as today. This
replaces the part of the seed decision that has the operator send `AddMember`; the post-deploy command, its stages and
its founding stay.

**Why:**
- No second way in: `AddMember` keeps one rule for who may add, and the seed walks the path a person walks.
- Rejected, an operator-only command: `AddMember` would accept an operator, a hole in the rule that a named operator
  changes no one's membership.
- Rejected, founding takes them all: `FoundOrganization` would carry a list of members, a second way to join that its
  proofs and the claim would have to cover.

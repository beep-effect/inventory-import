---
type: Decision
title: "Only an operator founds an organization, everywhere"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Remove it everywhere"
  - "Keep it without an operator"
recommended: "Remove it everywhere"
answer: "Remove it everywhere"
governs:
  - packages/access/host/src/AuthOptions.config.ts
supersedes:
  - "decisions/2026-12-16-create-organization-closes-per-stage-with-words-for-a-new-account"
---

# Only an operator founds an organization, everywhere

**Question.** May a new account still create its own organization where no operator is named?

**Answer.** Remove it everywhere. I chose; the agent recommended the same.

- A new account waits until an operator creates its organization or an admin adds it.
- The old People code, the site's own writer of people, can be deleted, and the Alchemy goal can finish.
- People changes are then made under `bun run dev`. In the lightweight app the People page can only be read. I accepted
  this.
- No stored organization is changed.

This replaces my choice of 16 December, which closed the route stage by stage and kept it in production until I
released the people model. What I chose then for a new account stays: the screen says "An operator or an admin adds you
to an organization".

**Rejected.** "Keep it without an operator". My choice of 16 December would have stayed, and the old People code with
it, because the organizations made that way need it. The last two items of the goal would have closed with that limit
written down, and the change already built would have been dropped.

**Reverse:** a new decision.

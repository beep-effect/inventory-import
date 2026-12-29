---
type: Decision
title: "An organization's people writes move to the model at its founding"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
governs:
  - packages/access/domain/src/Organization/OrganizationRecord.view.ts
  - packages/access/domain/src/People/MemberCommands.port.ts
  - packages/access/domain/src/People/People.handler.ts
  - apps/inventory/src/server/Models.service.ts
  - packages/access/domain/src/People/PeopleStore.port.ts
  - packages/access/host/src/PeopleStore.adapter.ts
  - packages/access/host/src/AuthOptions.config.ts
options:
  - "Per organization, at founding"
  - "A stage setting, after the seed"
  - "Wait for the People-screen slice"
recommended: "Per organization, at founding"
answer: "Per organization, at founding"
superseded_by:
  - "decisions/2026-12-29-people-are-changed-only-after-an-organization-is-set-up#an organization not founded in the record is written as before"
---

Asked as move 6's founding slice (founding, and `POST /people` on the model) was designed.

**Question:** The access model is hosted before the People page moves onto it. Until that page moves, how do an
organization's people writes (an add, a role change, a removal) move to the model?

**Answer:** I chose per organization, at its founding; the agent recommended the same.

- An organization not founded in the record is written as today. From its founding on, only the model writes its
  people: one writer per organization at every commit.
- No stored row changes. Example: "Rows Works", founded on the auth trial stage, adds Tom through the model while
  Northline there adds as today.
- An organization made by sign-up stays on today's path until the seeds slice founds it.

**Why:**
- No deploy refuses an add because the record is empty.
- Rejected, a stage setting turned on after the seed run: between the deploy and the seed every people write on that
  stage is refused, and an organization made by sign-up there is refused every change.
- Rejected, founding waits for the People-screen slice: no organization is founded on any stage until then.

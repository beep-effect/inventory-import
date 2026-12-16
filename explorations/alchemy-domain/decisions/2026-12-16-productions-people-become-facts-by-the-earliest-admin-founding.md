---
type: Decision
title: "Production's people become the model's facts by each organization's earliest admin founding it"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Earliest admin founds"
  - "Keep today's path"
recommended: "Earliest admin founds"
answer: "Earliest admin founds"
---

Asked as move 6's third slice (`MemberRows` writing the member rows) was designed.

**Question:** No stored member or line is lost: the rows that exist become the model's facts
([MemberRows writes the member, its line and the anchor](2026-12-15-member-rows-writes-the-member-its-line-and-the-anchor.md)).
Preview and staging are seeded by a command after a deploy, and production is never seeded
([a command seeds preview and staging after a deploy](2026-12-15-a-command-seeds-preview-and-staging-after-a-deploy.md)).
`AddMember` refuses every operator. How do production's existing organizations and people become the model's facts?

**Answer:** I chose that the earliest admin founds; the agent recommended the same.

- For each organization the operator sends `FoundOrganization` with the organization's earliest stored admin as its
  founder, under that admin's stored member id.
- That admin then adds the organization's other members through `POST /people`, each under their stored member id: the
  path the seed takes ([the seed adds people as each organization's first admin](2026-12-15-the-seed-adds-people-as-each-organizations-first-admin.md)).
  The add's handler takes a person's stored member id for this.
- Each stored row is adopted, with no new line
  ([a stored member row is adopted with no new line](../../../decisions/2026-12-16-a-stored-member-row-is-adopted-with-no-new-line.md)),
  so every foreign key keeps pointing at the same rows.
- This is not seeding: production gains no seeded organization or test account.
- Nothing of it is built in move 6's third slice, and no production release is implied. When it runs on production is
  a later step, and a production release stays Benjamin's.

**Why:**
- One path: `AddMember` keeps one rule for who may add, and production's people arrive as the seed's do.
- Rejected, production keeps today's People path until a later goal: nothing moves on production now, but two paths
  for people would live there, against
  [MemberRows writes all](2026-12-15-member-rows-writes-the-member-its-line-and-the-anchor.md).

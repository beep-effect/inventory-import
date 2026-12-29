---
type: Decision
title: "People are changed only after an operator has set up the organization"
date: 2026-12-29
state: answered
chose: benjamin
asked: dialog
options:
  - "Remove it everywhere"
  - "Keep it without an operator"
recommended: "Remove it everywhere"
answer: "Remove it everywhere"
supersedes:
  - "explorations/alchemy-domain/decisions/2026-12-16-an-organizations-people-writes-move-to-the-model-at-its-founding#an organization not founded in the record is written as before"
  - "decisions/2026-12-16-an-admin-confirms-a-held-directory-change-before-founding#Confirm writes through the stored path before the founding"
governs:
  - apps/inventory/src/server/Models.service.ts
  - packages/access/domain/src/Organization/OrganizationRecord.view.ts
  - packages/access/domain/src/People/MemberCommands.port.ts
  - packages/access/domain/src/People/People.handler.ts
  - packages/access/web/src/People/PeopleList.component.tsx
---

# People are changed only after an operator has set up the organization

No new question was put for this file. It records what the answer in
[only an operator founds an organization, everywhere](2026-12-29-only-an-operator-founds-an-organization-everywhere.md)
does to two older decisions, which that file does not name. The options and the answer above are that question's.

**What I accepted there.** "The old People code, the site's own writer of people, can be deleted." "People changes are
then made under `bun run dev`. In the lightweight app the People page can only be read."

**What follows for the two older decisions.**

- [People writes move to the model at founding](../explorations/alchemy-domain/decisions/2026-12-16-an-organizations-people-writes-move-to-the-model-at-its-founding.md):
  before its founding an organization was written the old way. That way is gone. Until an operator has set up the
  organization its people can be read and not changed. From the founding on, the model is the one writer, as before.
- [An admin confirms a held directory change before the founding](2026-12-16-an-admin-confirms-a-held-directory-change-before-founding.md):
  Confirm wrote through the old way. Before the founding the page now offers no Confirm. The change stays held and
  shown, and it can be dismissed.

No stored person, role or activity line is changed.

**Reverse:** a new decision.

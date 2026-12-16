---
type: Decision
title: "A held directory change replaces three answered decisions in part"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#6
options:
  - "Confirm all three"
  - "Decide with the People screen"
  - "Deactivation still cuts access"
recommended: "Confirm all three"
answer: "Confirm all three"
---

Asked as move 6's third slice (`MemberRows` writing the member rows) was reviewed.

**Question:** [a directory change is held for an admin](2026-12-16-a-directory-change-is-held-for-an-admin.md) was
asked with the words "no answered decision is superseded". Read against the decisions it touches, it replaces part of
three:

- [directory handoff role grant stays ours](../../../goals/better-auth-api/decisions/2026-12-10-directory-handoff-role-grant-stays-ours.md):
  the named directory-actor role write beside `relinkRemoved` goes, and the rows keep one writer.
- [a reactivated person returns with the directory's current grant](../../../decisions/2026-12-05-a-reactivated-person-returns-with-the-directorys-current-grant.md):
  reactivation no longer links the same membership again; the person comes back as a new member, with the role the
  directory grants now, once an admin confirms.
- [preserve other organization sessions](../../better-auth/decisions/2026-12-04-preserve-other-organization-sessions.md):
  Prairie access is no longer refused as soon as the directory deactivates; it ends when a Prairie admin confirms the
  removal. Another organization's session is kept, as before.

Does that decision replace those three parts?

**Answer:** I confirmed all three; the agent recommended the same. The directory-change decision names the three
parts in its `supersedes:` list, and each old decision is marked with what replaces it.

**Why:**
- A held change has to replace them: each says the directory's change lands at once, by a write that is not the
  model's.
- Rejected, deciding with the People screen: the three would read as standing until then while the answered
  directory decision already contradicts them.
- Rejected, deactivation still cuts access: the directory's deactivation would end the person's access at once outside
  the model, a second writer of the rows, against the held change just chosen.

**What it changes for the person:** a person the directory deactivates keeps their access to that organization until
one of its admins confirms the removal, and that admin is named in Activity as the one who removed them.

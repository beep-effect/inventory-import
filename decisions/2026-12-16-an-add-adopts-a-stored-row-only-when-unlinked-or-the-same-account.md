---
type: Decision
title: "An add adopts a stored member row only when the row has no account or the same account"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Adopt unlinked or same account"
  - "Adopt it anyway, as built"
  - "Refuse in the add's handler"
recommended: "Adopt unlinked or same account"
answer: "Adopt unlinked or same account"
decides: goals/alchemy-domain-uptake#6
governs:
  - packages/access/host/src/MemberRowStore.adapter.ts
  - packages/access/domain/src/People/MemberRowStore.memory.ts
supersedes:
  - "decisions/2026-12-16-a-stored-member-row-is-adopted-with-no-new-line#it adopts the row"
---

**Decision:** an add, a join or the founder of a founding, can find a member row already stored under the added
member's id in that organization ([a stored member row is adopted with no new line](2026-12-16-a-stored-member-row-is-adopted-with-no-new-line.md)).
That row can be linked to another account than the one added: the directory or a Better Auth route linked it, or the
id was reused. Does `MemberRows` still adopt it?

**Answer:** only when the row has no account or the same account as the one added. Such a row is adopted as before:
the account, the role and "not removed" are taken from the add, and no new "Added a person" line is written. A row
linked to a different account is not adopted: the write fails and that organization's people rows stop until the row
is repaired, as for a change whose row is gone
([a change for a member whose row is gone stops that organization's rows](2026-12-16-a-change-for-a-member-whose-row-is-gone-stops-that-organizations-rows.md)).
Nothing is skipped and no account is silently swapped. The other options were adopting the row whatever account it
holds, as built, which hands another person's row, with its name and everything that points at it, to the account
added; and refusing the add in the add's handler, before the model records it.

I chose; the agent recommended the same.

"No account" means a row never linked. A removed row holds no account either, but it is not adopted: a removed
member's id is never used again
([a removed person can be added again, under a new member id](2026-12-15-a-removed-person-can-be-added-again.md)),
so an add that names it stops that organization's rows like a row linked to another account. This follows from that
earlier answer; it was not part of this dialog.

**What it changes for the person:** nothing while member rows change only through the app and the seeds, whose rows
have no account or the account added. If a stored row holds someone else's account, that organization's People and
Activity pages show their error sentence until the row is repaired, once those pages read through the model; until
then the failure shows in the logs only. No one is ever shown under another person's row.

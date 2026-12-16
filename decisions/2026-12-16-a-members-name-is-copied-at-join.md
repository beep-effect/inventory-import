---
type: Decision
title: "A member's name is copied when they join and never refreshed"
date: 2026-12-16
state: answered
chose: benjamin
asked: dialog
options:
  - "Copy at join"
  - "Refresh on each write"
recommended: "Copy at join"
answer: "Copy at join"
decides: goals/alchemy-domain-uptake#6
governs:
  - packages/access/host/src/MemberRowStore.adapter.ts
---

**Decision:** each stored member row keeps a name, and the column cannot be empty. When `MemberRows` writes a member's
row, does that name follow later renames of the person's account (the directory can rename an account)?

**Answer:** it is copied from the account when the member joins and never refreshed, as today. Activity lines still
name people by the name read when the line is written
([a backfilled history line shows the name at backfill](2026-12-15-a-backfilled-history-line-shows-the-name-at-backfill.md)).
The copy is what names a removed person, whose row no longer links an account, in "Removed a person". The other option
was refreshing it on every write of that member, which follows a rename only when an event touches that member, so it
would still be stale between events.

I chose; the agent recommended the same.

**What it changes for the person:** nothing. A renamed person shows their new name on the People page and in new
Activity lines; their row keeps the name they joined under.

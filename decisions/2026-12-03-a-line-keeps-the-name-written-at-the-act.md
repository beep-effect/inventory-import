---
type: Decision
title: "A line keeps the name written at the act"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep names as written"
  - "Read the name by member id"
  - "Decide when a rename exists"
recommended: "Keep names as written"
answer: "Keep names as written"
---

**Question:** catalog-26. Every write copies the acting person's name as text beside the member's id, in twelve
columns (who decided a row, who confirmed, who took back, who created and last changed an item, the Activity line).
Should a line show the name as it was written at the act, or the member record's name as it is now, stored once and
read by id?

**Answer:** as written. I chose; the agent recommended the same (by dialog, 2026-12-03).

- A line keeps the name the person had when they acted. Nothing renames a member today, so both readings show the
  same thing now.
- The twelve columns stay. catalog-26 is dropped from the Alchemy domain uptake's move 3: no rewrite and no
  migration of stored rows.
- If the app ever gains a way to rename a member, this question is asked again then, as a new decision.

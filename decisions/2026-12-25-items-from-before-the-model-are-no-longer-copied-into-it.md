---
type: Decision
title: "Items from before the model are no longer copied into it, and Activity keeps its older lines"
date: 2026-12-25
state: answered
chose: orchestrator
asked: delegated
options:
  - "Stop the copying, keep Activity's older lines"
  - "Stop both"
  - "Keep both"
recommended: "Stop the copying, keep Activity's older lines"
answer: "Stop the copying, keep Activity's older lines"
decides: goals/alchemy-domain-uptake#3
supersedes:
  - "explorations/alchemy-domain/decisions/2026-12-10-items-stored-before-the-model-are-seeded-once"
  - "decisions/2026-12-15-the-seed-run-repairs-a-missed-removal"
  - "decisions/2026-12-15-a-seeded-item-keeps-its-stored-date"
  - "decisions/2026-12-15-the-seed-runs-every-ten-minutes"
  - "explorations/alchemy-domain/decisions/2026-12-18-a-seeded-item-starts-at-version-one"
---

# Items from before the model are no longer copied into it, and Activity keeps its older lines

**Question.** On 2026-12-25 Benjamin answered "Retire them now" about
[imports the catalog's model has no record of](2026-12-25-imports-the-model-has-no-record-of-are-retired.md). That
question left two things open: the copying of items stored before the model into it, and the Activity page, which reads
an older line of an import from the old table. What happens to each? Such items and lines can exist only in a local
development database. Nobody opened one to look, so there is no count.

**Answer.** The orchestrator, to whom Benjamin delegated the step that builds his answer, took the recommendation. The
copying stops, so its schedule, its repair of a missed removal, its stored date and its version rule have nothing left
to act on. The "created on" field stays readable, since recorded events hold it. Activity stays as
[Benjamin decided](2026-12-10-activity-reads-both-tables-without-doubles.md): each import line once, from both tables.

**Rationale.** The copying existed for items of imports that are now retired. An item saved, confirmed or taken back
today is in the model already. Activity is the record of what people did in the organization, not a part of one import.
The answer there promised that no earlier line disappears, and nothing in "Retire them now" takes that back. Reading
one table instead of two belongs to the step that moves those lines.

**What a person sees.** An import the model does not hold is not in the lists, and every address of it answers "No
import with that id in your organization." An item only the old table holds no longer reaches the Items page. No stored
row is deleted. [Commands](../docs/commands.md) says how to reset a local database.

**Rejected.** Stopping both would drop lines from Activity that people have read there. Keeping both would keep a job
that copies items of imports nobody can open.

**How to reverse.** A new decision. The old rows are still stored, so the copying could be built again until the old
tables are dropped.

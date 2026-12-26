---
type: Decision
title: "The copying of older items into the catalog's model stops"
date: 2026-12-26
state: answered
chose: benjamin
asked: dialog
options:
  - "Stop the copying"
  - "Keep the copying"
recommended: "Stop the copying"
answer: "Stop the copying"
decides: goals/alchemy-domain-uptake#3
supersedes:
  - "explorations/alchemy-domain/decisions/2026-12-10-items-stored-before-the-model-are-seeded-once"
  - "decisions/2026-12-15-the-seed-run-repairs-a-missed-removal"
  - "decisions/2026-12-15-a-seeded-item-keeps-its-stored-date"
  - "decisions/2026-12-15-the-seed-runs-every-ten-minutes"
  - "explorations/alchemy-domain/decisions/2026-12-18-a-seeded-item-starts-at-version-one"
---

# The copying of older items into the catalog's model stops

**Question.** On 2026-12-25 I chose to
[retire the imports the model has no record of](2026-12-25-imports-the-model-has-no-record-of-are-retired.md). That
question did not cover the job that copies items stored before the model into it. Does the copying stop too? The app is
not deployed, so such items can exist only in a local development database. Nobody opened one to look, so there is no
count.

**Answer.** Stop the copying. I chose; the agent recommended the same. Once the copying has stopped, an item that only
the old table holds no longer reaches the Items page. No stored row is deleted.

**Rationale.** The copying existed for the items of imports that are now retired. An item saved, confirmed or taken back
today is in the model already. "Keep the copying" would have kept a job that copies items of imports nobody can open.

**What it replaces.** Five earlier answers about these items:

- [copying them into the model once](../explorations/alchemy-domain/decisions/2026-12-10-items-stored-before-the-model-are-seeded-once.md);
- [repairing a missed removal](2026-12-15-the-seed-run-repairs-a-missed-removal.md);
- [keeping the stored date](2026-12-15-a-seeded-item-keeps-its-stored-date.md);
- [running the job every ten minutes](2026-12-15-the-seed-runs-every-ten-minutes.md);
- [starting a copied item at version one](../explorations/alchemy-domain/decisions/2026-12-18-a-seeded-item-starts-at-version-one.md).

The question did not ask about the older lines on the Activity page. They stay
[as I decided on 2026-12-10](2026-12-10-activity-reads-both-tables-without-doubles.md).

**How to reverse.** A new decision. The older rows stay stored, so the copying can be built again until step 10 of
[the settled steps](../goals/alchemy-domain-uptake/history/2026-12-25-how-the-old-import-tables-leave.md) drops the old
tables.

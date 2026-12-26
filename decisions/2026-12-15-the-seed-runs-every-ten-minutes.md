---
type: Decision
title: "The seed of items stored before the model runs every ten minutes"
date: 2026-12-15
state: superseded
chose: benjamin
asked: dialog
options:
  - "Every 10 minutes"
  - "Also at each deploy"
  - "Operator command only"
recommended: "Every 10 minutes"
answer: "Every 10 minutes"
decides: goals/alchemy-domain-uptake#4
superseded_by:
  - "decisions/2026-12-25-items-from-before-the-model-are-no-longer-copied-into-it"
---

**Decision:** items stored before the catalog model reach the Items page through a copy into the model. How does the
copy run?

**Answer:** every 10 minutes, from the model Worker's cron. A second run changes nothing and it never races a confirm,
since it skips the items of imports the model holds. The other options were also running it as a deploy step (one more
step in every deploy) and running it only from an operator command (no automatic catch-up).

I chose; the agent recommended the same.

**What it changes for the person:** after a deploy, or an import confirmed the old way, those items can take up to 10
minutes to appear on the Items page.

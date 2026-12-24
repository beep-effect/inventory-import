---
type: Decision
title: "Every open Items page reads again after an import"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Update every open page"
  - "Keep today's behaviour"
  - "Same browser only"
recommended: "Update every open page"
answer: "Update every open page"
decides: goals/alchemy-domain-uptake#4
supersedes:
  - "explorations/alchemy-domain/decisions/2026-12-04-the-items-page-learns-of-an-import-by-one-event#no view keyed by organization is built"
---

**Question.** Only the tab that confirmed an import, or took one back, read its Items page again when the items were
in or out. Another tab, or another person in the organization, kept old rows until they asked for the page again. Who
should see an import's items without reloading?

**Answer:** update every open page. We build the small view, keyed by organization. Each open Items page in that
organization reads its rows again once per finished import or take-back. Stored items don't change.

I chose; the agent recommended the same. The other options were to keep today's behaviour, or to update only the other
tabs of the same browser.

**What stays.** One event per import, as I chose on 2026-12-04, and one more per take-back. The view I ruled out then
was given every item's event. This one is given only those two, `ItemsWritten` and `ItemsTakenBack`, so the cost I
turned down does not come back. This decision replaces the sentence that ruled out a view keyed by organization, and
nothing else.

**What it changes for the person:** with the Items page open, another person's import shows up by itself once its
items are written, and leaves by itself once they are taken back. One person's edit to an item still does not
announce itself.

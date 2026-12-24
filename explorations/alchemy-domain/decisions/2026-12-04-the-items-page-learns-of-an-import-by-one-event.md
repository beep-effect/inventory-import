---
type: Decision
title: "The Items page learns of an import by one event"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "One event per import"
  - "Accept the per-org view"
  - "Leave web-32 out of move 4"
recommended: "One event per import"
answer: "One event per import"
decides: goals/alchemy-domain-uptake#4
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-24-every-open-items-page-reads-again-after-an-import#no view keyed by organization is built"
---

**Decision:** web-32, in move 4. An import can add or remove items over several minutes. How does the Items page stay
current while that happens? The question was put because a view keyed by organization, `ItemsChanged`, would be given
every item's event. For the largest import the brief costs, that is about 38,750 events, and for each further consumer
77,500 to 116,250 more requests per file. Those figures are worked out, not measured, and the brief does not include
that cost.

**Answer:** one event per import. When an import's items are written, the import says so with a single event
(`ItemsWritten`, proposed under decision 5), and an open Items page reads its page again once. No view keyed by
organization is built.

I chose; the agent recommended the same. The other options were to accept that view and its cost, or to leave web-32
out of move 4.

**What it changes for the person:** an open Items page catches up once an import's items are written, without being
reloaded. One person's edit to an item does not announce itself, so others with the page open see it only on their
next read of the page.

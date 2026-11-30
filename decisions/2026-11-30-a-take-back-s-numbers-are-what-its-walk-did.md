---
type: Decision
title: "A take-back's numbers are what its walk did, not the counts taken at the press"
date: 2026-11-30
state: answered
---

**Decision:** Under the model a take-back undoes the confirm's items one at a time after the press (catalog-22). The
press sends `TakeBackImport` with counts read from D1 then (how many items would be removed, restored and kept). If
someone edits an item between the press and the walk reaching it, the walk keeps that item, and the press's counts no
longer match what happened: "remove 149, keep 0" at the press, 148 removed and 1 kept by the walk. Which numbers the
audit line, the import's history and the Result step show.

**Answer:** What the walk did. The audit line, the history and the Result step are written when the walk finishes, from
what it actually removed, restored and kept, with an item edited late named among the kept. The counts taken at the
press stay on the `ImportTakenBack` event only. Until the walk finishes the Result step says the import is being taken
back. I chose; the agent recommended the same.

**Why:** the after-confirm rule (`docs/standards/after-confirm.md`): every number the person reads is read back from
what is stored. Rejected: writing the audit line at the press and a second correcting line after the walk, which can
show the person two lines for one take-back; and refusing the take-back when the walk's numbers differ, which a large
import being edited could hit again and again.

**Where:** catalog-22 (`goals/alchemy-domain-uptake/INVENTORY.md`): the `TakeBackItems` saga's result carries the
counts the audit line, the history and the Result step use; the projection on `ImportTakenBack` no longer writes the
audit line's numbers from the event.

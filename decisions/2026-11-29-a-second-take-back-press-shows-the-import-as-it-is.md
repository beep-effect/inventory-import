---
type: Decision
title: "A second take-back press shows the import as it is, with a line saying it was already taken back"
date: 2026-11-29
state: superseded
superseded_by:
  - "decisions/2026-12-26-a-second-take-back-says-nothing-on-the-result-step"
---

**Decision:** What a person reads when they press Take back on an import that was already taken back, from a screen
that has not heard about it yet (a second tab, or a press sent before the first answer came back). The model refuses
the press `NotImported` and writes nothing. Today it is answered with the import as it now is, without a word.

**Answer:** The Result step refreshes to the import as it now is, with a plain line such as "Already taken back by
Ana". It has no error tone: nothing went wrong and nothing changed. I chose; the agent recommended the same.

**Why:** the outcome is the one the person wanted, and the line says why the button did nothing. Rejected: showing the
refusal as a failed action, which reads as a problem; and today's refresh with no word.

**Where:** catalog-20 (`goals/alchemy-domain-uptake/INVENTORY.md`), the take-back sent as `TakeBackImport`. The
screen's words go in with the Result step's take-back (web work). Nothing is written to the data either way.

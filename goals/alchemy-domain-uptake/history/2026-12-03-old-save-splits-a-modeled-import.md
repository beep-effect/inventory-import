---
type: History
title: "The old save splits a modeled import"
description: "A decision saved through PUT /decisions on a modeled import never reaches the model, so the site and the model confirm different rows."
from: goals/alchemy-domain-uptake
---

Found 2026-12-03 while building tests-21, on the messy sample (200 rows).

**What happens.** The old save, `PUT /:id/decisions`, writes the site's store and sends the model nothing. Its
`importDecision` rows have no `draftHolds`, and the model's draft reads only rows that have one. Confirm then builds
two plans: the site's from its saved decisions, the model's from its own draft.

**Seen** (site handlers, the model on the memory host, the real SQL adapters on in-process SQLite; not on D1 or
Durable Objects):

| How the decisions were sent | Site: created, left out | Model: created, left out | Row 18, row 55 created |
| --- | --- | --- | --- |
| Old save, row 18's unit reverted | 154, 46 | 155, 45 | site: no, no; model: yes, no |
| Old save, that and row 55's cost accepted | 155, 45 | 155, 45 | site: no, yes; model: yes, no |
| `DecideRow`, row 18's unit reverted | 154, 46 | 154, 46 | both: no, no |

The second line is the trap: the totals agree and the rows do not.

**Who meets it.** The Review step sends its decisions through the model's acts (`DecideRow`), the third line, and
agrees. The split needs the old save on a modeled import, which the fallback Review still sends. The person then
reads the site's numbers on Result, Activity and Items; only the model's own read differs.

**What was done.** tests-21's case sends its decisions as the Review step does, and fails on the model's own
`ItemsWritten` when row 55's accept is left out. Nothing in the app was changed.

**Decided** (Benjamin, 2026-12-03): the old save is left as it is until it is retired with the catalog's screens,
and the gap must be closed before the Result step reads the model
(`explorations/alchemy-domain/decisions/2026-12-03-the-old-save-stays-until-retired-and-gates-the-result-move.md`).

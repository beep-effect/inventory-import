---
type: Decision
title: "The old save stays until it is retired, and gates the Result move"
date: 2026-12-03
state: answered
---

**Decision:** the old save, `PUT /:id/decisions`, which the fallback Review still sends, writes the site's store and
never reaches the model. On a modeled import the model can then confirm different rows than the site stores: on the
messy sample one row differs (row 18 or row 55), and with both decisions saved that way the totals agree at 155 while
the rows do not. What does the old save do until it is retired with the catalog's screens?

**Answer:** nothing changes now. The person keeps reading the site's numbers on Result, Activity and Items, and those
match what is stored; only the model's tables, which no screen reads yet, can differ. The gap must be closed before
the Result step reads the model (catalog-19): either the old save is gone by then, or that change closes it.

I chose; the agent recommended the same. The other two were to bridge the old save to the model now, on code due to
be removed, or to refuse it on a modeled import, which would stop a person on the fallback Review from saving.

**What it changes:** nothing stored and nothing built. catalog-19 gains a condition.

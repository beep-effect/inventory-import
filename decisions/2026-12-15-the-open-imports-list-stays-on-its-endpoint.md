---
type: Decision
title: "The first screen's list of open imports stays on GET /imports/open"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Stay on GET /imports/open"
  - "Short line from the model"
  - "Move the full review too"
recommended: "Stay on GET /imports/open"
answer: "Stay on GET /imports/open"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** the list of open imports would become a query of the model, but the model's Worker cannot build today's full view of an open import, which is assembled from stores the model does not hold. What does the list read?

**Answer:** it stays on `GET /imports/open` until no import staged before the model is still open; the past imports and the changed values move to queries. The other options were a short line built from the model's rows (an import staged before the model would show no correct count sentence) and moving the whole review behind model ports (a much larger build).

I chose; the agent recommended the same.

**What it changes for the person:** nothing. "N of M rows need a decision" stays right for every open import.

---
type: Decision
title: "The suggestion pass calls the model from the model's Worker, which holds the OpenRouter key"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "On the model's Worker"
  - "Only behind the site's Worker"
recommended: "On the model's Worker"
answer: "On the model's Worker"
decides: goals/alchemy-domain-uptake#5
---

**Decision:** the suggestion pass runs on the model's Worker. Where does the OpenRouter key it calls with live?

**Answer:** on the model's Worker, bound as `AI_MODEL`, `AI_FALLBACK_MODELS` and `OPENROUTER_API_KEY` in every stage
that sets a model. The site keeps its own binding for the table assistant until that moves too (catalog-44). The other
option kept one holder of the key behind the site's Worker, at the cost of a hop through the service binding for every
call of a pass.

I chose; the agent recommended the same.

**What it changes for the person:** nothing they see; two Workers hold the key until the table assistant moves.

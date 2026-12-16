---
type: Decision
title: "The suggestion pass names its agent inside the model, so no server call carries a header"
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Supersede it"
  - "Keep the header code unused"
recommended: "Supersede it"
answer: "Supersede it"
supersedes:
  - explorations/alchemy-domain/decisions/2026-12-03-a-server-call-names-its-acting-agent-in-a-header
decides: goals/alchemy-domain-uptake#5
---

**Decision:** the 2026-12-03 decision had the site send `x-inventory-acting-agent` on the catalog's server Api, so the
model knew the "Suggestions" agent acted. The `SuggestionPass` saga now runs inside the model as the member who pressed,
and nothing sends the header. What happens to that decision?

**Answer:** it is superseded. The pass names its agent inside the model, so no server call carries an acting agent in
a header, and the code that read it (`ActingAgent`, `asSuggester`, the server Api's own session) stays removed. The
other option restored the header reading with nothing sending it.

I chose; the agent recommended the same.

**What it changes:** no stored row changes. The model's session again names who acts only from the session cookie,
with no exception.

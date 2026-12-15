---
type: Decision
title: "A server call names its acting agent in a header"
date: 2026-12-03
state: superseded
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-15-the-suggestion-pass-names-its-agent-inside-the-model"
---

**Decision:** catalog-28 with access-05. The suggest path sends `RecordSuggestion` to the catalog's model, and the
event should name the person and the "Suggestions" agent (`asSuggester`). The model Worker's session builds the actor
from the session cookie with no agent, so an agent provided on the site's side never reaches `decide`. How does the
agent reach the model on a server call?

**Answer:** a header. The site sends `x-inventory-acting-agent` on the catalog's server Api, and that Api's session
alone reads it. It names an agent from a closed list (`ActingAgent`, today "Suggestions"), never a person and never a
cap: the member still comes from the session, and the model applies its own run of that agent to the member it
found. The member Api, the one a page reaches, ignores the header. An unknown name is a defect and runs nothing.

I chose; the agent recommended the same. The other two were to record the suggestion as the person alone until
move 5, or to hold the send until the `SuggestionPass` saga sends it from the model side.

**What it changes:** the rule in `apps/model/src/Session.layer.ts` that nothing names who acts from a header now has
one stated exception, which narrows the member and names nobody. No stored row changes.

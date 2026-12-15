---
type: Decision
title: Compose request context keys without changing their stored values
date: 2026-12-15
state: answered
decides: goals/identity-keys
chose: benjamin
asked: dialog
options:
  - Require a dedicated composer method for every RequestContext
  - Overload $I.id with two arguments for RequestContext
  - Keep the literal exception
recommended: Require a dedicated composer method for every RequestContext
answer: Require a dedicated composer method for every RequestContext
supersedes:
  - explorations/identity/decisions/2026-12-03-a-request-context-keeps-its-key
---

I chose the recommended dedicated method. Every `Domain.RequestContext` gets its key from its package's
`$I.requestContext("Actor", "CurrentActor")` pattern. The segment is explicit and stable across file moves.
Only this method emits the three-part key. Both existing keys must survive byte for byte because commands,
live sockets and jobs restore by key. The [earlier decision](2026-12-03-a-request-context-keeps-its-key.md)
explains the risk. This replaces the literal requirement while retaining its compatibility guarantee.

I also want composer enforcement for `Context.Service` tags and similar keys across the repository.

---
type: Decision
title: "a request context keeps the key it has: the two CurrentActor literals stay"
date: 2026-12-03
state: superseded
superseded_by:
  - "explorations/identity/decisions/2026-12-15-compose-request-context-keys"
---

Raised by the proof round: the reach review in `scratchpad/experiments/identity/review/reach/` read where a
`Domain.RequestContext` key goes. `CurrentActor` in `packages/catalog/domain` and in `packages/usage/domain` has the
key `@inventory/catalog-domain/Actor/CurrentActor` (and the usage one alike). The library captures it into every
command's `SendMeta.context`, carries it to the Durable Object, holds it in live-read socket attachments and in
scheduled jobs, and restores by it; a run in the experiment showed that code which meets a key it does not know
dies with "Unknown request context". `$I.id("CurrentActor")` would shorten the key. He was asked by dialog, with the
recommended option first, and chose it.

- Question: what happens to these two keys?
- Answer: "Keep the two literals (Recommended)". The key stays as written, as a block's name literal does: both are
  names the library sends or stores. The identity law holds a `Domain.RequestContext` key to the literal it has
  today, and a new request context is written in the same three-part form until this is reversed.
- Rationale: the person comes first. No command and no open screen can fail on a deploy for the sake of a uniform
  string, and what a hibernated socket does when it wakes with an old key was not measured. The cost is two keys in
  the old form, named in the standard as the one kind of key the composer does not write. Rejected: converting in a
  pull request of its own after a preview (a command or a live read caught between old and new code fails once);
  converting with a ninth patch to `@alchemy.run/domain` that lets a context answer to two keys for a release (one
  more patch to carry and to offer upstream).
- Reverse: convert both keys in one pull request of their own, after a preview shows what an open screen does
  across the deploy, and delete the law's rule for the kind.

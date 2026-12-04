---
type: Decision
title: "The pre-push hook reads the shared cache and writes nothing"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Read the shared cache, write nothing"
  - "A cache only the hook writes"
  - "Shared cache and CI's remote cache"
  - "Keep it cold"
recommended: "Read the shared cache, write nothing"
answer: "Read the shared cache, write nothing"
decides: goals/check-footprint#7
---

I chose that the pre-push hook reads the workstation's shared turbo cache and writes nothing to it. The agent
recommended the same. It is the cache `bun run check` already reads and writes. The hook's receipt says how many
tasks it replayed. The laws that are never cached run as now, and CI still runs after the push.

This changes one sentence of `docs/publication.md` ("Local Turbo replays are scoped to that run"), which
[the publication decisions](2026-12-03-local-checks-before-pr-publication.md) did not themselves settle. What the
hook covers does not change.

What it rests on: nine pushes of 2026-12-03 each ran 665 to 692 tasks in 28 to 33 minutes and replayed none. Read
against the shared cache, the first four would have replayed 193 to 230 of about 585 cacheable tasks. A cache kept
only between pushes would have replayed nothing in seven of the nine
([audit](../../../goals/check-footprint/AUDIT.md), "Why almost nothing replays").

What it risks: a task that reads a file it does not declare could replay a stale pass. The hash experiment in
[check-footprint](../../../goals/check-footprint/SPEC.md)'s constraints is the guard, and CI the backstop.

Turned down: a cache only the hook writes, the remote cache as well, and keeping the hook cold.

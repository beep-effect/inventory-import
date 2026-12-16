---
type: Decision
title: "Plain Vite answers live reads"
date: 2026-12-16
state: answered
chose: orchestrator
asked: delegated
options:
  - "Make live reads work there"
  - "Say it is limited"
recommended: "Make live reads work there"
answer: "Make live reads work there"
supersedes:
  - "explorations/alchemy-domain/decisions/2026-12-03-plain-vite-stays-without-live-reads"
  - "decisions/2026-12-09-the-review-needs-the-alchemy-stack-until-the-member-socket-is-fixed"
  - "explorations/ideal-architecture/decisions/2026-11-30-bun-run-dev-starts-alchemys-stack-and-keeps-its-data#nothing is pushed live under plain Vite"
governs:
  - apps/inventory/src/server/MemberSocket.layer.ts
  - apps/inventory/src/server/MemberSocket.rules.ts
---

# Plain Vite answers live reads

Question: Benjamin asked in chat for issue #1484 to be resolved. It reports that the lightweight server
(`bun run --cwd apps/inventory dev`) answers every member socket with 400. He had chosen on 2026-12-03 to leave that
server without live reads and to say so. Should the issue be resolved by fixing the socket, or by the words alone?

Answer: fix the socket. The orchestrator chose this from his request. He was not shown his earlier pick when he made
it, so this stays on the list of choices for him to confirm.

Two things changed since that pick. The limit cost more than the Match step: a row settled in one tab stayed open in
a second one until it was reloaded, and "Take back this import" waited too. And the words did not hold: the 2026-12-09
decision called the fix separate work and opened the issue for it.

What it changes: the site's Worker serves a live read inside the request that opened its socket, in development only.
A deployed Worker does not hold the code. Root `bun run dev` stays the way to run the app as it is deployed, and the
only one that keeps what the models hold across a restart.

Rejected: the words alone, since they leave the issue open; retiring the server, which the 2026-12-03 question also
offered, since the browser checks and the slow tests start it.

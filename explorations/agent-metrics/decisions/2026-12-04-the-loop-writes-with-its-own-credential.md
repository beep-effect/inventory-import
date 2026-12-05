---
type: Decision
title: "The loop writes to its prefix with its own credential"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-loop#2
options:
  - "Separate loop credential"
  - "Rebuild credential plus a route"
  - "In-memory store for now"
recommended: "Separate loop credential"
answer: "Separate loop credential"
---

I chose a separate loop credential. The agent recommended the same. The ingest Worker gains a `loop/` route that
accepts only its own secret, and that secret may only list, read and write once under `loop/`. The loop never holds
the rebuild credential.

This keeps [what the loop may read](2026-12-04-the-loop-reads-tables-outcomes-and-redacted-transcripts.md) true by
construction: the process that cuts replay candidates cannot read the raw evidence, even by mistake. The cost is one
more Worker secret to provision and a Worker deploy, both mine.

Rejected:

- The rebuild credential with a `loop/` route added. No new secret, but the loop's process could read the raw
  evidence, and only policy would stop it.
- An in-memory store for now. The command would print its counts and write nothing to R2, so step 2's acceptance
  would wait for a later pull request.

---
type: Decision
title: "Print reasons to terminal"
date: 2026-12-09
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Print reasons to terminal"
  - "Keep it quiet"
recommended: "Print reasons to terminal"
answer: "Print reasons to terminal"
---

# Print reasons to terminal

I chose; the agent recommended the same.

A capture that stopped on refusals said only "The same request was refused three times", and its receipt holds hashes,
so each failure needed a rerun with a debug line (and, on a signed-in target, another sign-in) to explain.

- Each refusal prints one line to the capture's terminal: its label, method, origin and path, reason and count. Never
  the query, a header value or a body.
- The receipt file stays as it is: hashes and counts only. Nothing new is written to disk.

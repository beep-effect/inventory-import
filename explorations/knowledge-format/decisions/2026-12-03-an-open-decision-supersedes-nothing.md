---
type: Decision
title: "An open decision supersedes nothing"
date: 2026-12-03
state: answered
reversal: "Accept `supersedes:` on an open decision and have the command write `superseded_by:` only once it is answered."
---

Question: a decision that is still `state: open` has no answer. May it carry `supersedes:` naming an answered decision?

Answer: no. `supersedes:` on a decision whose `state` is `open` fails the check with the line and the reason, and `bun run beep decisions supersede` marks nothing for it. The old decision stays in force until the new one is answered. No file had this on 2026-12-03. He was asked by dialog, with this option first. "I chose; the agent recommended the same."

Rationale: a question nobody has answered replaces nothing, and an old decision that reads dead with nothing in its place misleads whoever opens it. Rejected: allowing it and marking the old file only on the answer (one more state for the check to hold), and allowing it as first built.

Lands with: [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md), step 1.

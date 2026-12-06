---
type: Decision
title: "Pull requests left after the drain go through the gate once main is green"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Gate after main is green"
recommended: "Gate after main is green"
answer: "Gate after main is green"
---

Question: what happens to the pull requests left after the admin drain?

Answer: I chose to put them through the gate after main is green. The agent recommended the same.

The other labels offered in the dialog were not preserved, so `options` lists only the recommended label, which was
also the answer.

Why: the drain is an exception for work already ready; what is left merges the ordinary way, `bun run beep pr merge
<n> --wait --head <sha>`, which refuses while main is red and checks the head against the current main.

Rejected: the other options were not preserved; any other route would merge without the gate's check.

Reverse: record a new decision naming another route for the leftovers.

---
type: Decision
title: "The five \"Confirmed\" lines appended before the freeze stay as written"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave them as written"
  - "One confirming decision for the five"
recommended: "Leave them as written"
answer: "Leave them as written"
reversal: "Write one decision in Benjamin's words whose `confirms:` names the five, so the command prints them as confirmed."
---

Question: step 3 of [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md) records Benjamin's confirmation of a choice the orchestrator made as [a new decision with `confirms:`](2026-12-03-a-confirmation-is-a-decision-with-confirms.md). Five decisions under `explorations/module-taxonomy/decisions/` already carry a "Confirmed" line that was appended before the freeze: four of 2026-12-01 (an in-memory union sits in the rules file that reads it; the client's call runtime is call-runtime; the client's toasts live in toast-browser; the review region's two write props are keepState and keepAct) and one of 2026-12-02 (access-web opens its value and browser files). What happens to those five?

Answer: nothing. They stay as written. Each file is frozen and already says that it was confirmed and when; `bun run beep decisions list --unconfirmed` prints them among the old decisions whose body records a delegation and whose fields cannot say who chose. He was asked by dialog, with this option first. "I chose; the agent recommended the same."

Rationale: the line in each file is the record of what happened, and [no old decision is given the who-chose fields](2026-12-03-no-old-decision-is-given-the-who-chose-fields.md) for the same reason: nothing is written in his name that he did not word. Rejected: one new decision that confirms the five, which would make the command print them as confirmed but needs words he has not said.

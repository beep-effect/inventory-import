---
type: Decision
title: "The freeze covers every decision, the product decisions of the root included"
date: 2026-12-03
state: answered
reversal: "Leave the root `decisions/` out of the freeze check by its folder."
---

Question: step 1 of [`decisions-frozen`](../../../goals/decisions-frozen/SPEC.md) refuses a change to a decision once `main` holds it as answered. Does that cover the 83 product decisions of the root `decisions/` (each `state: answered`, in Benjamin's voice), or only the 380 architecture decisions under `explorations/*/decisions/`? (A further 26 decisions are filed under `goals/*/decisions/`; the dialog did not count them.) [A decision is frozen once answered](2026-12-03-a-decision-is-frozen-once-answered.md) left this open.

Answer: every decision. One rule holds every file of type `Decision`, 489 on `main` today (83 in the root, 380 under explorations, 26 under goals): a product decision is not reworded after the app was built on it, a change of mind is a new file with `supersedes:`, and the command marks the old one. The target of a link may still be repaired. "I chose; the agent recommended the same."

Rationale: a product decision is as much an event as an architecture one, and the app's rules cite it. Two kinds of decision under two rules would have to be learned by every session. Rejected: freezing the architecture decisions only, under which a product answer rewritten after the fact goes unnoticed.

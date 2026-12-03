---
type: Decision
title: "The out-of-band agent changes the harness only by opening a pull request a person merges"
date: 2026-12-03
state: answered
reversal: "Limit it to a private report, or let it merge when a held-out replay improves."
---

Question: what may the out-of-band agent do with what it finds? Checked in [report 02](../research/02-the-field.md): the one independent test of a self-editing-playbook method found weak gains, and single runs mislead. The repository's rule today is that nothing merges unless Benjamin asks.

Answer: it opens pull requests. On a schedule it reads the record and opens ordinary pull requests that change a skill, rule, hook or doc, each stating its evidence as counts (no session content) and what it expects to change. I merge or close them; their outcomes are recorded like any other change. The loop cannot alter the harness on its own. "I chose; the agent recommended the same."

Rationale: beep-effect's loops stopped at the report, where every change still needed someone to do the work; a pull request is the work done and waiting. Its change then passes the same checks, and is judged by the same [rework rule](2026-12-03-held-up-is-rework-within-thirty-days.md), as anyone's. Rejected: reports only; merging its own change when a held-out set of replayed tasks improves over repeated runs (needs the replay evals built and trusted first, and puts instruction changes on `main` that no person read).

Not settled by this: where it runs and how often; what it must show before opening one (a count, a replay, repeated runs); how many it may have open.

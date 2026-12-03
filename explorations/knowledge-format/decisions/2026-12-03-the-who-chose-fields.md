---
type: Decision
title: "The who-chose fields are `chose`, `asked`, `options`, `recommended` and `answer`"
date: 2026-12-03
state: answered
reversal: "Drop `asked`, or add `delegatedBy:` naming the decision that delegated the choice."
---

Question: which names and shapes do the fields of [who chose is fields on a new decision](2026-12-03-who-chose-is-fields-on-a-new-decision.md) take?

Answer: five fields.

- `chose:` is `benjamin` or `orchestrator`.
- `asked:` is `dialog`, `chat` or `delegated`: how the question was put.
- `options:` is the list of the labels offered.
- `recommended:` is one of them.
- `answer:` is one of them, or Benjamin's own words when he answered outside the options.

Agreement is computed: `agree` when `answer` equals `recommended`, `against` otherwise, and `unknown` for a decision without the fields. An open decision carries `options` and `recommended` only. "I chose; the agent recommended the same."

Rationale: these are the facts the sentence "I chose; the agent recommended the same" already states, each in a place a command can read. Rejected: the same without `asked` (a delegated choice is then marked by `chose: orchestrator` alone); a further `delegatedBy:` on every delegated choice.

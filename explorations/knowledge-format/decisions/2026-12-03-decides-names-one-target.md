---
type: Decision
title: A decision's optional decides field names one target
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - One target
  - A list of targets
recommended: One target
answer: One target
reversal: Supersede this decision if a single answer needs several explicit targets.
---

Question: when a new decision reaches outside its own folder, should the optional `decides` field name one target or hold a list? No existing file uses the field.

Answer: “One target (Recommended) — write decides: goals/forms#7 for the one question and answer recorded in that decision.” I chose; the agent recommended the same.

Rationale: a single identifier records what the decision's one answer settles. The [allowed targets](2026-12-03-what-a-decision-may-decide.md) are a goal, one of its numbered steps, or an exploration. A decision may omit the field. A list would let the same answer claim several targets.

---
type: Decision
title: "A merge held up unless its lines are rewritten within 30 days or main went red on it"
date: 2026-12-03
state: answered
reversal: "Count only stated signals (a revert, a 'Mends main:' fix, a decision against the agent, a held finding)."
---

Question: what says a merged change "held up"? Explicit reverts cannot carry it alone: 2 revert commits among about 1,130 merges to `main` since 2026-11-01 (one is `459b89103`). GitHub review threads are empty here, and a pull request merges in a median of 14.5 minutes.

Answer: rework within 30 days. A merge is marked reworked when later commits within 30 days rewrite the lines it added (from git blame), and separately when `main`'s CI went red on it. Explicit reverts count too. "I chose; the agent recommended the same."

Rationale: it is automatic and hard to game, where stated signals alone would leave most merges "unknown" for good. Rejected: explicit signals only; both kept as two columns never added together.

Not settled by this: a planned next step of the same goal rewrites lines too, and would read as rework; whether a rewrite by a later step of the same packet is left out is a question for when packets enter the model. The rule is measured for how often it is right before any number built on it is shown.

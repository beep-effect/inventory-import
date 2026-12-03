---
type: Decision
title: Typed references and broader relations count as term uses
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Count typed relations
  - Count document uses only
recommended: Count typed relations
answer: Count typed relations
reversal: Supersede this decision before changing which incoming relations the inventory counts.
---

Question: for “a term nothing points at,” does a narrower term count as a reference to its broader term?

Answer: count typed relations. A document’s `terms` entry and a narrower term’s `broader` value each point at
their resolved target. Exclude links in Markdown bodies, including the generated glossary. I chose; the agent
recommended the same.

Rationale: [Carried goal names Goal](2026-12-03-goal-is-the-broader-term-for-carried-goal.md), so Goal already
has an incoming relation. With the original 26 working terms and no document uses, 25 have no incoming relation.

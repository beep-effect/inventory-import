---
type: Decision
title: "The overload-block law reads member duals"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "The law reads them itself"
  - "Extend the model now"
  - "Exempt member duals"
recommended: "The law reads them itself"
answer: "The law reads them itself"
---

The model exposes overload records for exported duals. A dual on a class static or an interface member raised how to check its overload blocks. He was asked by dialog, with the recommended option first, and chose it.

- Question: How should the overload-block law check a member dual?
- Answer: "The law reads them itself (Recommended)". The law reads those signatures from the syntax tree and requires the same blocks. The site shows no per-overload block for a member dual until the model is extended.
- Rationale: Reading the signatures enforces the rule within the existing model. “Extend the model now” would add site-facing records in this step. “Exempt member duals” would leave their blocks unchecked.
- Reverse: Extend the model to emit member overloads and have the law and site read those records.

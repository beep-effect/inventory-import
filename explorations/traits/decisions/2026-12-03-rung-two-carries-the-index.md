---
type: Decision
title: "The rung 2 trait carries the shipped-schema index as context"
date: 2026-12-03
state: answered
reversal: "Run the trait on its five fields alone and report that count instead."
---

Question: whether `reuse-the-shipped-schema` is given a list of what `effect/Schema` ships, since a model reading one chunk of one file cannot see what exists elsewhere.

Answer: yes. The trait's body lists what `effect/Schema` ships by wire type, taken from the generated `schema-idioms` index, inside the 24,000-byte request limit. The report says the result was got with the list. "I chose; the agent recommended the same."

Rationale: without it the expected answer is mostly inconclusive. Rejected: no context (a weaker count for this rung), and both as two runs (more spend for a comparison nobody needs yet).

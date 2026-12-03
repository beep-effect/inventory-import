---
type: Decision
title: "The ontology's labels in another language are a sidecar file per language beside the vocabulary module"
date: 2026-12-03
state: answered
reversal: "A command folds the sidecars into the vocabulary module as a map per term."
---

Question: where the ontology's Spanish labels and definitions are written, when all 116 terms are in `Terms.vocab.ts` with the language fixed to English (erp-ontology decision 11).

Answer: a sidecar file per language beside the vocabulary module, typed by the term keys: a missing or stray term does not compile, and one preferred label per language holds by construction. It is also the glossary the translation check reads. erp-ontology decision 11 is amended by a new decision file in that packet when the goal that builds this is specified. "I chose; the agent recommended the same."

Rationale: one diff per language and the vocabulary module stays readable. Rejected: a map from language tag to text inside each term (the module grows with every language), and term labels as ordinary catalog entries (the projector would depend on the screens' catalog format).

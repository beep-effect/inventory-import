---
type: Decision
title: Documents list the glossary terms they use
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - List of terms
  - One term per document
recommended: List of terms
answer: List of terms
reversal: Supersede this decision before limiting a document to a single term.
---

Question: how may a document that is not a Term name the glossary words it uses?

Answer: a document of any of the fifteen non-Term types may give a list, for example
`terms: [terms/goal, terms/lane]`. I chose; the agent recommended the same.

Rationale: a document can use several glossary words. The field is optional. None of the 1,335 non-Term documents
had a term-reference field when this was decided. Terms keep their [broader relation](2026-12-03-terms-relate-by-broader-only.md).

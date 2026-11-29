---
type: Decision
title: "schema-first names TestSchema for new codec tests and accepts both forms for SF-7"
date: 2026-11-29
state: answered
reversal: "Take the sentence out of schema-first.md; tests already written on TestSchema stay."
---

Question: SF-7 spells out by hand what `TestSchema`'s `verifyGeneration` and `verifyRoundTripEffect` do, and 30 test
files follow it. TestSchema is marked unstable upstream, and only its Effect forms and `verifyGeneration` pass
`promises:check`. Does the standard name it?

Answer: yes, for new codec tests: the Effect forms (`succeedEffect`, `failEffect`, `verifyRoundTripEffect`) and
`arbitrary().verifyGeneration()`. SF-7 accepts both forms, and the 30 existing generation files stay until each is
touched for another reason. "I chose; the agent recommended the same."

Rationale: the census shows most codecs lack a round trip (`ItemRow` and `ItemInsert` among them), and this gives
it to new ones with no churn. Rejected: moving all 30 files and deleting `generatesOnlyValid` now (a large change
that proves nothing new, on a module upstream may reshape); leaving the standard (nothing asks for the round trip).

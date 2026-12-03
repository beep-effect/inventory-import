---
type: Decision
title: "The glossary and taxonomy cover the repository's working words and the trade words, in one mechanism"
date: 2026-12-03
state: answered
reversal: "Structure the repository's working words only and leave docs/glossary.md and the ERP vocabulary as they are."
---

Question: what does the structured glossary and taxonomy cover? Today `docs/glossary.md` holds the inventory trade words as prose, and the ERP vocabulary generates its concept schemes from a TypeScript module.

Answer: both, as schemes of one system: the repository's working words (module kinds, law and standard names, packet words such as goal, lane and step, the five outcomes) and the trade words. The research weighs reusing the ERP vocabulary's module, so there is one glossary and not two. "I chose; the agent recommended the same."

Rationale: a word defined in two systems is defined twice, and the vocabulary module already gives a term an identifier and a generated scheme. Rejected: the working words only, and the trade words only: each leaves the other half as prose that nothing checks.

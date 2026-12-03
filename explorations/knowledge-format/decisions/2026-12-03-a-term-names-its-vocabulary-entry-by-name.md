---
type: Decision
title: "A term names its ERP vocabulary entry by name, and no such term is written yet"
date: 2026-12-03
state: answered
reversal: "Name the entry by its full IRI, or write a term file for each class of the vocabulary by a command."
---

Question: how does a term point at its entry of the ERP vocabulary (`packages/kernel/src/Terms.vocab.ts`)? Its 88 entries are the party and identity model (`Organization`, `Tenant`, `Member`, `Role`, `Grant` and the rest); none of the 48 trade words of `docs/glossary.md` is among them today. [A term is a file](2026-12-03-a-term-is-a-file-and-the-glossary-is-generated.md) left this open.

Answer: by name. `vocabulary: Member` names the entry by its key in the vocabulary's literal, and the check holds that the entry exists. Such a term carries no definition of its own, and the generated page prints the vocabulary's. Step 3 of [`terms`](../../../goals/terms/SPEC.md) lands the field, the check and a fixture that fails it; a term file for a vocabulary word is written only when Benjamin asks for one. "I chose; the agent recommended the same."

Rationale: the key is what the code already uses, and the base of the IRI is still the `example.org` placeholder, so every term would break when it changes. The glossary is the words a person reads in a file of stock; `IdentityEvidence` and `ModelCall` are not among them. Rejected: the full IRI; a term for each of the 17 classes now.

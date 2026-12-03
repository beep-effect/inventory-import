---
type: Decision
title: "A glossary term is a file of its own, and the glossary page is generated"
date: 2026-12-03
state: answered
reversal: "Write the terms as entries of a vocabulary module beside the ERP one, and generate the page from it."
---

Question: how is a glossary term written? Today the 48 trade words are bullets on one page (`docs/glossary.md`), the working words (goal, packet, lane, law, ledger) are defined nowhere, and the ERP ontology's terms are one TypeScript literal (`packages/kernel/src/Terms.vocab.ts`). One mechanism covers working words and trade words ([decision](2026-12-03-one-glossary-for-working-words-and-trade-words.md)).

Answer: a file per term, `docs/terms/<slug>.md`, of type `Term`, decoded by a `Term` schema: its label, its other spellings, its definition, its broader term, and the mistake an import makes with it. Its identifier is `terms/<slug>`, and a document points at it with a typed link. `docs/glossary.md` is generated. A word the ERP vocabulary also defines points at that entry and does not repeat its definition. "I chose; the agent recommended the same."

Rationale: one fact to a file, so two sessions adding a term never meet; a term is a document like any other, held by the same check and reached by the same kind of link ([report 06](../research/06-the-adhd-run.md), `grok-2`). The ERP vocabulary stays what it is, the formal model of the records, with its text changed only by a decision; the glossary is the words a person reads. Rejected: entries of a vocabulary module (one mechanism with the ontology, one shared file every new term edits, definitions written as TypeScript strings); the page kept with anchors (no shape, one shared page).

Ruled out by the ADHD run and not part of this: reading all prose against the terms' spellings, and a forced link on a term's first use ([report 06](../research/06-the-adhd-run.md), the traps).

Not settled by this: the fields of a `Term` word for word, how a term points at an ERP vocabulary entry, and whether a taxonomy is more than `broader`.

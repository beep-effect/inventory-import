---
type: Goal
title: "terms"
description: "A glossary of one file a term for the repository's working words and the trade words, each with an identifier a document can point at, the glossary page generated, and an ERP word pointing at its vocabulary entry."
status: active
from: explorations/knowledge-format
---

# `terms`

Graduated from [the knowledge-format exploration](../../explorations/knowledge-format/README.md) on 2026-12-03. The
plan is its [brief](../../explorations/knowledge-format/BRIEF.md); the ideas weighed and the ones ruled out are
[research 06](../../explorations/knowledge-format/research/06-the-adhd-run.md), "The term is a controlled lexicon".

## Objective

A word the repository uses in a fixed sense (goal, packet, lane, law; item, unit of measure, kit) has one file
that says what it means, an identifier a document points at, and a page a person can read that is printed from
those files.

## Non-goals

Prose is not read against the terms' spellings, and no link is forced on a term's first use. The ERP vocabulary
(`packages/kernel/src/Terms.vocab.ts`) is not moved, copied or reworded: its text changes only by a decision of
its own packet. No SKOS or other RDF is generated. No single table or module holds every term.

## Constraints

- Each step is its own pull request, and `bun run check` passes on each.
- A term is a document held by `documents-graph`'s schemas and links; this goal adds one type and its link kinds.
- The definition of a working word is Benjamin's: each is drafted from the sentence that already uses the word in
  `CLAUDE.md` or a README and shown to him before it lands.
- The trade words move by a command, word for word, with nothing dropped: the 48 of `docs/glossary.md` are 48
  files, and the generated page says what the hand-written one said.
- The move of the glossary is a sweep (`docs/standards/sweeps.md`).

## Acceptance

- [ ] `docs/terms/<slug>.md` of type `Term` is held by a schema; a term with no label or no definition fails
      `bun run docs:check`.
- [ ] The working words Benjamin accepted are term files, each with the sentence he accepted.
- [ ] `docs/glossary.md` is generated from the term files and refused by `bun run docs:check` when out of date;
      every word and every "Mistake" of the page as it was on `main` is in the generated one.
- [ ] A term that names an entry of the ERP vocabulary that does not exist fails the check, and such a term has no
      definition of its own.
- [ ] A document's link to a term that does not exist fails the check, and
      `bun run beep docs links terms/<slug>` prints the documents that point at a term.
- [ ] "A term nothing points at" is a question with its fixture, printed and not refused.

## Open, Benjamin's

Deferred by [the brief matches](../../explorations/knowledge-format/decisions/2026-12-03-the-brief-matches.md):
the fields of a `Term` word for word, the wording of each working word, how a term names an ERP entry, and
whether a taxonomy is more than `broader` (step 1 and step 3).

## Decisions

All in [the packet's decisions](../../explorations/knowledge-format/decisions/), one file each. This goal stands on
[a term is a file and the glossary is generated](../../explorations/knowledge-format/decisions/2026-12-03-a-term-is-a-file-and-the-glossary-is-generated.md)
and [one glossary for working words and trade words](../../explorations/knowledge-format/decisions/2026-12-03-one-glossary-for-working-words-and-trade-words.md).
A step that meets a new question writes it there.

---
type: Goal
title: "terms"
description: "A glossary of one file a term for the repository's working words and the trade words, each with an identifier a document can point at, the glossary page generated, and an ERP word pointing at its vocabulary entry."
status: done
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

- Each step is its own pull request, and `bun run check` passes on each. Step 2 uses [separate pull requests for the tested command and its output](../../explorations/knowledge-format/decisions/2026-12-03-three-migrations-use-separate-sweep-prs.md).
- A term is a document held by `documents-graph`'s schemas and links; this goal adds one type and its link kinds.
- The definition of a working word is Benjamin's: each is drafted from the sentence that already uses the word in
  `CLAUDE.md` or a README and shown to him before it lands.
- The trade words move by a command, word for word, with nothing dropped: the 48 of `docs/glossary.md` are 48
  files, and the generated page says what the hand-written one said.
- The move of the glossary is a sweep (`docs/standards/sweeps.md`).

## Acceptance

- [x] `docs/terms/<slug>.md` of type `Term` is held by a schema; a term with no label or no definition fails
      `bun run beep docs check`.
- [x] The working words Benjamin accepted are term files, each with the sentence he accepted.
- [x] `docs/glossary.md` is generated from the term files and refused by `bun run beep docs check` when out of date;
      every word and every "Mistake" of the page as it was on `main` is in the generated one.
- [x] A term that names an entry of the ERP vocabulary that does not exist fails the check, and such a term has no
      definition of its own.
- [x] A document's link to a term that does not exist fails the check, and
      `bun run beep docs links terms/<slug>` prints the documents that point at a term.
- [x] "A term nothing points at" is a question with its fixture, printed and not refused.

## Open, Benjamin's

Answered on 2026-12-03 as the goals began: a term's parts are the frontmatter fields `title`, `description`,
`aliases`, `mistake`, `broader` and `section` ([decision](../../explorations/knowledge-format/decisions/2026-12-03-a-terms-parts-are-frontmatter-fields.md));
terms relate by `broader` only ([decision](../../explorations/knowledge-format/decisions/2026-12-03-terms-relate-by-broader-only.md)); the twenty-six working
words and the sentence of each ([decision](../../explorations/knowledge-format/decisions/2026-12-03-twenty-six-working-words.md), step 1); a term names its
entry of the ERP vocabulary by name, and no such term is written until Benjamin asks for one
([decision](../../explorations/knowledge-format/decisions/2026-12-03-a-term-names-its-vocabulary-entry-by-name.md), step 3). Nothing is deferred; a `broader`
link between two working words is proposed by the step and accepted by Benjamin.

## Decisions

All in [the packet's decisions](../../explorations/knowledge-format/decisions/), one file each. This goal stands on
[a term is a file and the glossary is generated](../../explorations/knowledge-format/decisions/2026-12-03-a-term-is-a-file-and-the-glossary-is-generated.md)
and [one glossary for working words and trade words](../../explorations/knowledge-format/decisions/2026-12-03-one-glossary-for-working-words-and-trade-words.md).
A step that meets a new question writes it there.

## Closing note

Each working or trade term has a file and a stable identifier. The glossary is generated from those files,
and the document check verifies its contents and its typed references. The [closing history](history/2026-12-03-close.md)
records the original trade rows, the ERP vocabulary lookup and the incoming-link check.

Opened from [the packet brief](../../explorations/knowledge-format/BRIEF.md). One file a term, the glossary page generated. Waits on: `documents-graph` 5.

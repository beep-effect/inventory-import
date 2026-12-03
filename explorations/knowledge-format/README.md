---
type: Exploration
title: Knowledge format
description: Which standard the repository's documents follow (Open Knowledge Format today), whether goals and explorations join docs as connected data, and how the repository gets a structured glossary and taxonomy.
status: active
stage: shape
next: The third round goes to Benjamin (terms and the glossary, generated RDF, OKF 0.3, frozen decisions and supersession, what from means, the defects on main); then the brief.
goals: []
---

# Knowledge format

Benjamin's request is in [CAPTURE.md](CAPTURE.md). Decisions are one file each in `decisions/`.

| Report | Headline |
| --- | --- |
| [01 The documents as they are](research/01-the-documents-as-they-are.md) | 937 files, 27 types and 5,440 links; one type has a declared shape, no link has a kind, six links are broken and the check passes. |
| [02 OKF, Vault-LD and DOT-LD](research/02-okf-vault-ld-and-dot-ld.md) | None gives the four must-haves. OKF 0.3 forbids a reader to refuse; Vault-LD has typed frontmatter links, Python tools and names a document by its file name. |
| [03 The rest of the field](research/03-the-rest-of-the-field.md) | Nothing adoptable gives all four. The two that do are built, not installed: our own schemas in our own command, and SHACL over RDF we generate. |
| [04 What practitioners say](research/04-what-practitioners-say.md) | OKF has the adoption and none of the strictness; Vault-LD has no reported user; people who run such folders use a type, a status, one file a fact and a check of their own. |
| [05 A graph over the real documents](research/05-a-graph-over-the-real-documents.md) | The whole graph builds and answers in a quarter of a second; plain TypeScript answered everything an RDF store did; a relation written at both ends has drifted in eleven places, and `from:` carries three meanings. |
| [06 The ADHD run](research/06-the-adhd-run.md) | 34 ideas from five providers, twelve of them traps. The top three are one design: a link written once with its inverse printed, a decision frozen once answered, a packet as a saved question. Each holds under attack, amended. |

## Where the documents stand

Counted on `main` at `918786d6` on 2026-12-03; [report 01](research/01-the-documents-as-they-are.md) has the whole
count and how it was made.

- 937 Markdown documents: `docs/` 64, `goals/` 279, `explorations/` 514 and the root `decisions/` 80. The first
  three are each checked as an Open Knowledge Format v0.2 bundle by `bun run docs:check`; `decisions/` is not.
- The check runs the validator the OKF skill ships, a Bash file vendored unchanged
  (`packages/tooling/tool/cli/src/commands/Docs/Okf.check.ts`). The format asks one thing of a file's frontmatter: a
  `type`. What a type must carry is declared for one type: a `Decision` is an Effect Schema of title, date and
  state (`packages/tooling/tool/cli/src/commands/Decisions/Decisions.schema.ts`).
- 27 different `type` values are in use, `Note` beside `note` among them, and 11 of them on one file each. 461
  files are a `Decision`, 126 a `History`.
- A link is a plain Markdown link, and nothing says what kind it is. Three fields hold a relation: `from` (279
  files), `goals` (10) and `supersedes` (1).
- 5,440 links go from one document to another, 1,147 of them from one of the four folders into another. Six
  point at a file that is not there, and the check passes.
- Under `packages/` and `apps/`, 266 files cite a `goals/` or `explorations/` path 582 times, mostly a comment
  naming the decision a line follows.

## What is decided

Eight answers, 2026-12-03, each a file in `decisions/`:

- The standard must give a shape per type, typed checked links, terms with identifiers, and questions over the
  graph.
- A document type is an Effect Schema; whatever the standard needs beside it is generated, and the check is our own
  command.
- The glossary and taxonomy cover the repository's working words and the trade words, in one mechanism.
- Our own schemas are the law, and the files stay valid OKF. Vault-LD's arrangement is borrowed, not adopted.
- Three layouts were weighed, and nothing moves: the check reads `docs/`, `goals/`, `explorations/` and the root
  `decisions/` as one corpus.
- A typed link is a frontmatter field written once, at the end that asserts it; the other end is printed. A body
  link is prose, held only to exist.
- A document's identifier is its kind and slug (`goals/forms`, `goals/forms#7` for a part), resolved by the check.

## Open questions

For the third round:

- How a term is written (a file each, or an entry of a vocabulary module) and whether the glossary reuses the ERP
  vocabulary module.
- Whether any RDF is generated, and with which validator (this reopens erp-ontology's choice of `shacl-engine`).
- OKF 0.2 or 0.3, and the `x-` prefix for our own link fields.
- Whether a decision is frozen once answered, what of it, and where its being superseded is written.
- What `from:` means on a file that is not a goal, how a carried goal records its origin, and what a reader on
  GitHub sees in place of a packet's hand-written `goals:` list.
- What happens to the defects found on `main`: six broken links, twelve frontmatter blocks that are not YAML,
  eleven goals missing from one packet's list.
- Whether a trial comes before a goal.

## Trail

- 2026-12-03: captured; the documents counted on `main`.
- 2026-12-03: four decisions answered in one round; a deep-research run and five lanes on five providers started
  (Muse Wonder 1.0, Grok 4.7, GPT-6.2 Astra, Fable 5.2, Gemini 4 Neon), each lane under its own frame.
- 2026-12-03: the deep-research run confirmed 25 claims on OKF, Vault-LD and DOT-LD and reached nothing else; a
  second run read the rest of the field (117 claims stood, 20 corrected) and timed a graph over the real
  documents. Five reports written.
- 2026-12-03: the Gemini lane returned; all 34 ideas scored by three judges and clustered, the top three deepened
  and each attacked against the repository ([report 06](research/06-the-adhd-run.md)). Second round asked.
- 2026-12-03: four more answered: our own schemas with OKF kept, no move, a link written once, kind and slug as
  the identifier.

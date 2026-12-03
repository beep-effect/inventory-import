---
type: Exploration
title: Knowledge format
description: Which standard the repository's documents follow (Open Knowledge Format today), whether goals and explorations join docs as connected data, and how the repository gets a structured glossary and taxonomy.
status: graduated
stage: graduated
next: The three goals are being built in order, a pull request a step; the questions each step deferred are asked as it is reached and filed in decisions/.
goals: [documents-graph, decisions-frozen, terms]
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
count and how it was made. The list is that day's snapshot: since step 3 of
[the documents-graph goal](../../goals/documents-graph/PLAN.md), `bun run docs:check` holds all four folders,
`decisions/` included, to OKF 0.3 with the repository's own TypeScript check, and runs no Bash validator.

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

## Goals

Graduated on 2026-12-03 from [the brief](BRIEF.md), which Benjamin signed that day
([decision](decisions/2026-12-03-the-knowledge-format-brief-matches.md)). All three came from the brief.

| Goal | What it is | Waits on |
| --- | --- | --- |
| [documents-graph](../../goals/documents-graph/SPEC.md) | The four folders read as one checked graph: a schema per type, typed links, identifiers, questions | nothing |
| [decisions-frozen](../../goals/decisions-frozen/SPEC.md) | A decision cannot change once answered; supersession and confirmation are new files | `documents-graph` 1 |
| [terms](../../goals/terms/SPEC.md) | One file a term, the glossary page generated | `documents-graph` 5 |

The defects the research found on `main` are fixed apart from this packet, in pull request 799.

## What is decided

Seventeen answers, 2026-12-03, each a file in `decisions/`:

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
- A term is a file of its own (`docs/terms/<slug>.md`); the glossary page is generated; an ERP word points at its
  vocabulary entry.
- No RDF is generated until something needs it; link kinds keep published names so an export is a mapping.
- A decision is frozen once answered; a change of mind is a new file with `supersedes:`, and a command marks the
  old one with `superseded_by:`.
- The bundles move to OKF 0.3 with plain key names; the conformance check becomes our own, with a real YAML parse,
  and the vendored Bash validator goes.
- The work is three goals in order: `documents-graph`, `decisions-frozen`, `terms`.
- `from:` is a typed link on goals only; a carried goal adds `carriedFrom:`; elsewhere it is dropped or becomes
  `about:`.
- A packet's goals are printed by a command; its hand-written `goals:` list and Goals table go, which amends
  "goals without a brief".
- The defects on `main` are fixed now, in a pull request of their own.
- The brief matches.

## Open questions

Fifteen of the deferred questions were answered on 2026-12-03 as the goals began, each a file in `decisions/`:

- `documents-graph`: [the frozen log is quoted and re-pinned](decisions/2026-12-03-the-frozen-log-is-quoted-and-re-pinned.md)
  (step 2); [our statuses stay as they are](decisions/2026-12-03-our-statuses-stay-as-they-are.md) (step 3);
  [fifteen document types](decisions/2026-12-03-fifteen-document-types.md) and
  [a type carries what its files carry today](decisions/2026-12-03-a-type-carries-what-its-files-carry-today.md)
  (step 4); [a carried goal names ideal-architecture](decisions/2026-12-03-a-carried-goal-names-ideal-architecture.md)
  (step 6); [what a decision may decide](decisions/2026-12-03-what-a-decision-may-decide.md) (step 8).
- `decisions-frozen`: [the freeze covers every decision](decisions/2026-12-03-the-freeze-covers-every-decision.md)
  and [a superseded decision's state](decisions/2026-12-03-a-superseded-decisions-state.md) (step 1);
  [who chose is fields on a new decision](decisions/2026-12-03-who-chose-is-fields-on-a-new-decision.md) and
  [the who-chose fields](decisions/2026-12-03-the-who-chose-fields.md) (step 2);
  [a confirmation is a decision with `confirms:`](decisions/2026-12-03-a-confirmation-is-a-decision-with-confirms.md)
  (step 3).
- `terms`: [a term's parts are frontmatter fields](decisions/2026-12-03-a-terms-parts-are-frontmatter-fields.md),
  [terms relate by `broader` only](decisions/2026-12-03-terms-relate-by-broader-only.md) and
  [twenty-six working words](decisions/2026-12-03-twenty-six-working-words.md) (step 1);
  [a term names its vocabulary entry by name](decisions/2026-12-03-a-term-names-its-vocabulary-entry-by-name.md)
  (step 3).

Still deferred, Benjamin's when step 8 of `documents-graph` prints the count: whether the product decisions that
link a goal are given `decides:` by a command.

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
- 2026-12-03: four more answered in a third round: a term is a file, no RDF until needed, a decision is frozen
  once answered, OKF 0.3 with plain key names and a check of our own.
- 2026-12-03: a fourth round answered (three goals, `from:` on goals only, a packet's goals printed, the defects
  fixed now in pull request 799). The brief written and signed; graduated to `documents-graph`,
  `decisions-frozen` and `terms`.

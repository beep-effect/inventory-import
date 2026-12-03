---
type: Exploration
title: Knowledge format
description: Which standard the repository's documents follow (Open Knowledge Format today), whether goals and explorations join docs as connected data, and how the repository gets a structured glossary and taxonomy.
status: active
stage: research
next: The research comes back (a deep-research run and five provider lanes); the reports are written and the second round goes to Benjamin.
goals: []
---

# Knowledge format

Benjamin's request is in [CAPTURE.md](CAPTURE.md). Decisions are one file each in `decisions/`.

## Where the documents stand

Read from `main` at `918786d6` on 2026-12-03:

- Three folders are each checked as an Open Knowledge Format v0.2 bundle by `bun run docs:check`: `docs/` (63
  Markdown files), `goals/` (277) and `explorations/` (498). The root `decisions/` (80 product decisions) is not
  one of the three.
- The check runs the validator the OKF skill ships, a Bash file vendored unchanged
  (`packages/tooling/tool/cli/src/commands/Docs/Okf.check.ts`). The format asks one thing of a file's frontmatter: a
  `type`. What a type must carry is nowhere declared.
- 27 different `type` values are in use, among them `Note` beside `note`, and one file whose `type` is a sentence
  (`type: the line says it where the body is read.`). 448 files are a `Decision`, 124 a `History`.
- A link is a plain Markdown link. Nothing says what kind of link it is: `from:` on a goal and `goals:` on an
  exploration are the only relations a field holds, and one decision file has a `supersedes`.
- 5,409 Markdown links sit inside the three bundles and `decisions/`; 1,155 of them cross from one folder to
  another. Outside the documents, 311 files cite a `goals/` or `explorations/` path, 266 of them under `packages/`
  and `apps/` (723 citations, mostly a comment naming the decision a line follows).

## What is decided

Four answers, 2026-12-03, each a file in `decisions/`:

- The standard must give a shape per type, typed checked links, terms with identifiers, and questions over the
  graph.
- A document type is an Effect Schema; whatever the standard needs beside it is generated, and the check is our own
  command.
- The glossary and taxonomy cover the repository's working words and the trade words, in one mechanism.
- Three layouts are weighed, none chosen: all under `docs/`, the folders joined where they are, a part-move.

## Open questions

Which standard, which layout, and how a term gets its identifier: each waits on the research.

## Trail

- 2026-12-03: captured; the documents counted on `main`.
- 2026-12-03: four decisions answered in one round; a deep-research run and five lanes on five providers started
  (Muse Wonder 1.0, Grok 4.7, GPT-6.2 Astra, Fable 5.2, Gemini 4 Neon), each lane under its own frame.

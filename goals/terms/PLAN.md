---
type: Plan
title: "terms, plan"
description: The four steps of the terms goal, a pull request each, and their status.
---

# Plan

[SPEC](SPEC.md) holds the objective and acceptance; the
[brief](../../explorations/knowledge-format/BRIEF.md) holds the sketch. Status is `todo`, `doing`, `done` or
`dropped`, and nothing else is written in that cell but a link: a lane's notes go in `history/<date>-<lane>.md`.

| # | Step | Waits on | Status |
| --- | --- | --- | --- |
| 1 | The `Term` type and its schema; `docs/terms/`; the working words as the first files, each sentence accepted by Benjamin | `documents-graph` 5 | done [history](history/2026-12-03-working-words.md) |
| 2 | The 48 trade words of `docs/glossary.md` written as term files by a command; the page generated and held current | 1 | done [history](history/2026-12-03-glossary-sweep.md) |
| 3 | A term names its entry of the ERP vocabulary, checked to exist, and carries no definition of its own | 1 | done [history](history/2026-12-03-vocabulary-definitions.md) |
| 4 | A typed link from a document to a term; `docs links terms/<slug>`; the question "a term nothing points at" | 1, `documents-graph` 8 | done [history](history/2026-12-03-document-term-links.md) |

## Closing note

All four steps are complete. The migration preserved every trade definition and mistake, including entries
that crossed lines on the original page. The generated glossary displays both directions of the relationship
between Carried goal and Goal from the one field on Carried goal. The [closing history](history/2026-12-03-close.md)
records the pull requests and the checks for the completed glossary.

---
type: Decision
title: "The list of document types closes at fifteen"
date: 2026-12-03
state: answered
reversal: "Add a type back by its schema and one command over the files that were folded, which are listed here."
---

Question: which document types does step 4 of [`documents-graph`](../../../goals/documents-graph/SPEC.md) close the list at? `main` holds 1,009 documents under 28 `type` values, 13 of them on one or two files ([report 01](../research/01-the-documents-as-they-are.md), recounted on 2026-12-03).

Answer: fifteen, and `Term` when the terms goal adds it. A new type needs a schema and Benjamin's word. "I chose; the agent recommended the same."

| Type | Files on `main` | After |
| --- | --- | --- |
| Decision | 499 | 499 |
| History | 142 | 142 |
| Reference | 87 | 88 |
| Research | 66 | 66 |
| Plan | 54 | 54 |
| Goal | 51 | 51 |
| Standard | 38 | 38 |
| Brief | 18 | 18 |
| Exploration | 11 | 11 |
| Capture | 7 | 7 |
| Decisions (a frozen log) | 6 | 6 |
| Index | 2 | 2 |
| Guide | 1 | 17 |
| Note | 1 | 6 |
| Glossary | 1 | 1 |

Folded, 22 files, each changing its `type:` line by a command:

- Into `Guide`, 16 files, all under `docs/`: Tooling Guide (6), Component Guide (2), Playbook (2), and one each of Architecture Overview, Integration Guide, Code Patterns, QA Report, Folder Guide and Lesson.
- Into `Note`, 5 files: Upstream Note (4) and `note` (1, a second spelling of `Note`).
- Into `Reference`, 1 file: Scope.

Rationale: a type earns its place when its shape or its rule differs, and the folded ones carry the same keys as each other (`title`, `description`, sometimes `tags` or `status`). Rejected: keeping all 27 with only `note` merged; folding only the nine types on a single file.

Not counted here: `docs/index.md` (the bundle's root index, with `okf_version` and no `type`) and the two index pages with no frontmatter (`docs/reviewing/index.md`, `docs/standards/index.md`), which Open Knowledge Format reserves by name; step 3 holds them to the format's rule for a reserved file.

Corrected after the dialog: the table shown to Benjamin gave `Note` as "1 → 7"; it is 1 + 5 = 6.

---
type: Research
title: "The documents as they are: 937 files, 27 types, 5,440 links"
description: "A count of the repository's Markdown documents on main at 918786d6: the types and frontmatter keys in use, the links between documents, what the check holds today and what it lets through, measured against the four things the next standard must give."
from: explorations/knowledge-format
---

# The documents as they are

Counted on `main` at `918786d6` on 2026-12-03, from the tracked files only. A throwaway reader took each file's
first frontmatter block and every relative Markdown link in its body, and resolved the link against the file's
folder. Nothing was changed. The reader is not committed.

## How many, and where

| Folder | Markdown files | Checked as an OKF bundle |
| --- | --- | --- |
| `docs/` | 64 | yes |
| `goals/` | 279 | yes |
| `explorations/` | 514 | yes |
| `decisions/` (root, product decisions) | 80 | no |
| All four | 937 | |

Two files have no frontmatter: `docs/reviewing/index.md` and `docs/standards/index.md`.

## Types

27 `type` values are in use. Nothing lists them, and nothing says what a type must carry.

| Type | Files | | Type | Files |
| --- | --- | --- | --- | --- |
| Decision | 461 | | Tooling Guide | 6 |
| History | 126 | | Decisions (a frozen log) | 6 |
| Reference | 87 | | Capture | 6 |
| Research | 60 | | Upstream Note | 4 |
| Plan | 50 | | Component Guide, Index, Playbook | 2 each |
| Goal | 47 | | 11 more | 1 each |
| Standard | 37 | | | |
| Brief | 17 | | | |
| Exploration | 10 | | | |

The 11 types on one file each are QA Report, Scope, Architecture Overview, Guide, Glossary, Lesson, Code Patterns,
Integration Guide, Folder Guide, and `Note` beside `note` (two spellings of one type). `Reference` is the
catch-all: 87 files, from a census of one package to a concept note on a library.

## Frontmatter keys

Fifteen keys are in use across the 935 files that have frontmatter.

| Key | Files | Said where |
| --- | --- | --- |
| `type`, `title` | 934 each | The format asks for `type`; `title` is our habit |
| `description` | 473 | A decision has none: its title is the decision |
| `date`, `state` | 461 each | Every decision; `explorations/README.md` names the three states |
| `from` | 279 | Goals, histories and research: the packet a file belongs to |
| `reversal` | 114 | A quarter of the decisions; the rest say how to reverse in the body, or do not |
| `tags` | 111 | Free words; no list of them exists |
| `status` | 94 | Goals and explorations; the two READMEs name the words, and the check reads them from there |
| `stage`, `next`, `goals` | 10 each | Explorations |
| `supersedes` | 1 | One decision |
| `generated`, `okf_version` | 1 each | |

A decision's `state` is `answered` on 460 files and `superseded` on one. `open` is allowed and unused: a question
is asked and answered in the same sitting, so an open decision is not written.

## Links

- 5,499 relative links are written in the documents, 5,440 of them to another document.
- 1,147 cross from one of the four folders into another. These are what a move rewrites.
- Six point at a file that is not there, and `bun run docs:check` passes. Four are a decision or history file one
  `../` short of the folder it means (`explorations/ideal-architecture/decisions/…change-classification-round-one…`
  to `../../goals/ci-speed/SPEC.md`, for one). The validator does not read a link at all.
  Corrected the same day, when they were fixed (pull request 799): five are broken, each one `../` short; the
  sixth, `[ui](ui.md)` in `goals/focus-and-friction/PLAN.md`, sits inside a code span and is not a link. The
  reader that counted them did not skip code.
- 166 of the 461 decision files are linked from no other document. They are reachable only by a listing of their
  folder or by a search.
- A relation is said in a field in three places: `from` (279 files), `goals` (10) and `supersedes` (1). `from` and
  `goals` say the same relation from both ends, written twice by hand: a goal's `from:` names its exploration, and
  the exploration's `goals:` lists the goal.
- No link says what kind it is. "This goal rests on that decision", "this decision replaces that one" and "see
  also" are all the same Markdown link.

Six older packets also keep a frozen `DECISIONS.md` of numbered rulings, and the documents and code cite those by
number ("decision 9d", "decision 124"). A number has no address of its own: it is a line somewhere in a long file.

## Citations from code

Under `packages/` and `apps/`, 266 files cite a `goals/` or `explorations/` path 582 times. Nearly all are a
comment that names the decision or the plan a line follows; 66 distinct Markdown files are named in full, and the
rest name a folder. Nothing checks that a cited file exists.

## File names

A document's file name is not its identity: 794 names serve 937 files. `SPEC.md` and `PLAN.md` are 47 files each,
`README.md` 14, `BRIEF.md` 10. A standard that names a document by its file name alone (Vault-LD does,
[report 02](02-okf-vault-ld-and-dot-ld.md)) needs an identifier written into each of these.

## What the check holds today

`bun run docs:check` is six checks under `packages/tooling/tool/cli/src/commands/`:

- **Decisions** (`Decisions/`). The frozen logs are unchanged, and a file of a `decisions/` folder is named
  `<date>-<slug>.md` and says its type, title, date and state. This is the one document type that already has a
  declared shape: `Decision` is an Effect Schema (`Decisions.schema.ts`) of file, title, date and state, the state
  one of `open`, `answered` and `superseded`. `reversal` and `supersedes` are not in it.
- **Plan status and plan changes** (`Docs/PlanStatus.check.ts`, `Docs/PlanChanges.check.ts`). A plan's status cell
  is one word, and a branch changes a plan `main` holds only in those cells and in new rows.
- **The commands page and the laws page** are current and in order.
- **Open Knowledge Format** (`Docs/Okf.check.ts`). The validator the OKF skill ships, a Bash file vendored
  unchanged, runs over the three bundles. It fails a file with no `type` (an `index.md` is let off), and warns of a missing title or
  description and of a status that is not the format's own. This repository's own part refuses to pass when the
  validator looked at no file, and reads a goal's and an exploration's statuses from the two READMEs.

Against the four things the next standard must give
([decision](../decisions/2026-12-03-the-four-things-the-standard-must-give.md)):

| Must give | Today |
| --- | --- |
| A shape per type | For one type of 27. A `Decision` is held to its schema; any other `type` passes, with any fields. `status` is held to a list in two folders. |
| Typed, checked links | No. A link has no kind and no check reads one. Six targets are missing now. |
| Terms with identifiers | No. `docs/glossary.md` is prose. The ERP vocabulary gives its own terms identifiers and nothing in the documents points at them. |
| Questions over the graph | No. `rg '^status:' goals` and `bun run beep decisions list` are the two questions that can be asked. |

## What already works and should not be lost

- One fact, one file. A decision is a file, a lane's note is a file, and two sessions do not meet in one
  (`explorations/merge-conflicts/`).
- Every file reads as plain Markdown on GitHub, in WebStorm and through `grep`.
- The words a field may hold are written once, in a README, and the check reads them from there.
- The ERP vocabulary already has what the documents lack: one TypeScript module that gives a term its identifier
  and generates the concept schemes ([erp-ontology report 05](../../erp-ontology/research/05-term-model.md),
  [report 10](../../erp-ontology/research/10-taxonomies.md)).

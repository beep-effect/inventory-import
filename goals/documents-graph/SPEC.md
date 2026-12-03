---
type: Goal
title: "documents-graph"
description: "The documents of docs/, goals/, explorations/ and decisions/ read as one checked graph: a schema for every document type, links typed and written once, identifiers resolved, and questions asked of the whole."
status: done
from: explorations/knowledge-format
---

# `documents-graph`

Graduated from [the knowledge-format exploration](../../explorations/knowledge-format/README.md) on 2026-12-03. The
plan is its [brief](../../explorations/knowledge-format/BRIEF.md); what the documents hold today is
[research 01](../../explorations/knowledge-format/research/01-the-documents-as-they-are.md), the timing of a graph
over them [research 05](../../explorations/knowledge-format/research/05-a-graph-over-the-real-documents.md), and
the three sketches this goal builds, with what a sceptic found wrong in each,
[research 06](../../explorations/knowledge-format/research/06-the-adhd-run.md).

## Objective

`bun run beep docs check` holds what a document of each type must carry and what each of its links may point at, a
relation is written in one place, and a person or an agent can ask a question of all the documents with one
command.

## Non-goals

The brief's No-gos: no folder moves, no RDF, SHACL or JSON-LD, no Python or Bash, no `id:` written into a file, no
inverse written by hand, no `x-` prefix, no check that fails because a date passed, no file every session writes,
and no link kind read from a body link. Freezing a decision is `decisions-frozen`'s; the glossary is `terms`'.
The 582 citations in code and an address for a ruling inside a frozen log are later.

## Constraints

- Each step is its own pull request, and `bun run check` passes on each. Steps 6 and 7 use [separate pull requests for the tested command and its output](../../explorations/knowledge-format/decisions/2026-12-03-three-migrations-use-separate-sweep-prs.md).
- A step prints what disagrees before anything fails: a finding becomes a refusal only in a pull request that
  leaves `main` clean of it.
- A pass that rewrites many documents is a sweep (`docs/standards/sweeps.md`): its command alone, rerun and never
  hand-merged, on a branch of Markdown alone where a plan is touched.
- Every document type is an Effect Schema, written schema first (`docs/standards/schema-first.md`); the graph is
  plain TypeScript built from the decoded values.
- A file reads as plain Markdown on GitHub and through `grep` after every step.
- `CLAUDE.md`, `explorations/README.md`, `goals/README.md` and the skills that state the scheme change in the step
  that changes what they say.

## Acceptance

- [x] `bun run beep docs graph` prints, for the four folders read as one corpus, the count of documents, of types
      and of links, and lists frontmatter that does not parse as YAML and links whose target is missing; a link
      inside a code span or a fence is not counted.
- [x] A document whose frontmatter is not a YAML mapping, and a body link to a file that is not there, each fail
      `bun run beep docs check` with the file and the line.
- [x] `bun run beep docs check` holds every document of the four folders, the root `decisions/` included, to OKF 0.3 in
      TypeScript, and runs no Bash file.
- [x] A document whose `type` no schema declares, and a frontmatter key its type does not declare, each fail
      `bun run beep docs check` with the list of what is allowed.
- [x] A link field that names a document that does not exist, or one of a kind the field does not take (a goal's
      `from:` naming a decision), fails `bun run beep docs check` with the kinds it takes.
- [x] `from:` is on goals only; `rg -l '^from:' goals explorations docs` lists SPEC files and nothing else.
- [x] `bun run beep docs links explorations/ideal-architecture` prints every goal whose `from:` names the packet,
      with its status; no exploration's frontmatter has `goals:`, and a hand-written one fails the check.
- [x] `bun run beep docs packet goals/forms` prints the goal's own files and every decision that decides it,
      wherever it is filed.
- [x] Each question of the graph has a fixture in the package's tests that it fails on, and
      `bun run beep docs check` fails when "no active goal rests on a superseded decision" is not empty.
- [x] The time of a fresh run of the whole documents check is measured after step 5 and after step 8 and written
      in that step's history (research 05 timed the bare read at about a quarter of a second; no limit is set
      here, since a limit is Benjamin's).

## Open, Benjamin's

Answered on 2026-12-03 as the goal began: the frozen log whose frontmatter does not parse has its description
quoted and its hash re-pinned in step 2
([decision](../../explorations/knowledge-format/decisions/2026-12-03-the-frozen-log-is-quoted-and-re-pinned.md));
our statuses stay under OKF 0.3
([decision](../../explorations/knowledge-format/decisions/2026-12-03-our-statuses-stay-as-they-are.md), step 3);
the four carried goals name `explorations/ideal-architecture` in `from`
([the first three](../../explorations/knowledge-format/decisions/2026-12-03-a-carried-goal-names-ideal-architecture.md),
[alchemy-off-the-pin](../../explorations/knowledge-format/decisions/2026-12-03-alchemy-off-the-pin-names-ideal-architecture.md),
step 6); `decides:` names a goal, a step or a packet and a product decision may leave it out
([decision](../../explorations/knowledge-format/decisions/2026-12-03-what-a-decision-may-decide.md), step 8).

The list of types closes at fifteen ([decision](../../explorations/knowledge-format/decisions/2026-12-03-fifteen-document-types.md)), and each type must
carry what every file of it carries today
([decision](../../explorations/knowledge-format/decisions/2026-12-03-a-type-carries-what-its-files-carry-today.md), step 4).

Step 8 counted the 22 product decisions with goal citations. [They stay as written](../../explorations/knowledge-format/decisions/2026-12-03-the-22-linked-product-decisions-stay-as-written.md).
A new decision may [name one target](../../explorations/knowledge-format/decisions/2026-12-03-decides-names-one-target.md).

## Decisions

All in [the packet's decisions](../../explorations/knowledge-format/decisions/), one file each. The ones this goal
stands on: [our own schemas are the law](../../explorations/knowledge-format/decisions/2026-12-03-our-own-schemas-are-the-law-and-the-files-stay-valid-okf.md),
[the folders are joined where they are](../../explorations/knowledge-format/decisions/2026-12-03-the-folders-are-joined-where-they-are.md),
[a link is written once](../../explorations/knowledge-format/decisions/2026-12-03-a-link-is-written-once-at-the-end-that-asserts-it.md),
[an identifier is a kind and a slug](../../explorations/knowledge-format/decisions/2026-12-03-a-documents-identifier-is-its-kind-and-slug.md),
[OKF 0.3 with plain key names](../../explorations/knowledge-format/decisions/2026-12-03-the-bundles-move-to-okf-0-3-with-plain-key-names.md),
[`from:` is a link on goals only](../../explorations/knowledge-format/decisions/2026-12-03-from-is-a-link-on-goals-only.md),
[a packet's goals are printed](../../explorations/knowledge-format/decisions/2026-12-03-a-packets-goals-are-a-sentence-and-a-command.md)
and [no RDF until something needs it](../../explorations/knowledge-format/decisions/2026-12-03-no-rdf-is-generated-until-something-needs-it.md).
A step that meets a new question writes it there.

Opened from [the packet brief](../../explorations/knowledge-format/BRIEF.md). The four folders read as one checked graph: a schema per type, typed links, identifiers, questions. Waits on: nothing.

## Closing note

The four document folders are checked together. A goal names the exploration that opened it. Authors can list
the goals opened by an exploration with `bun run beep docs links` and assemble a goal’s files and decisions with
`bun run beep docs packet`. The [closing history](history/2026-12-03-close.md) records the eight steps and
how their results were verified.

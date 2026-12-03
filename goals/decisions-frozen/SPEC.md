---
type: Goal
title: "decisions-frozen"
description: "A decision cannot change once main holds it as answered: a change of mind is a new file with supersedes, a command marks the old one, and who chose and who confirmed are said in fields."
status: done
from: explorations/knowledge-format
---

# `decisions-frozen`

Graduated from [the knowledge-format exploration](../../explorations/knowledge-format/README.md) on 2026-12-03. The
plan is its [brief](../../explorations/knowledge-format/BRIEF.md); the sketch and what a sceptic found wrong in it
are [research 06](../../explorations/knowledge-format/research/06-the-adhd-run.md), idea 2.

## Objective

A decision file says what was decided on its date and never anything else. What happened to it later (it was
superseded, in whole or in part; Benjamin confirmed it) is a new file that points back, and the old file shows
that it is dead to anyone who opens it.

## Non-goals

No hash of an Answer pinned into a citation. No decision that fails the check because a date passed or because
another decision superseded what it cites. The eight frozen logs stay as they are, held by their hash. No backfill
that invents an answer or a recommendation for an old file. The typed links between other documents are
`documents-graph`'s.

## Constraints

- Each step is its own pull request, and `bun run check` passes on each.
- Step 1 lands whole: the refusal, the `supersedes:` it points a writer at, the command that marks the old file
  and the changed instructions arrive together, so no decision is ever unable to say it is dead.
- The freeze compares with `main` where the frozen logs compare with a hash; the pull request that does it records
  why as a decision.
- The two values written before the freeze stay as they are: the sentence under `supersedes:` in
  `explorations/merge-conflicts/decisions/2026-11-29-no-law-registry.md`, and the `state: superseded` of
  `explorations/ideal-architecture/decisions/2026-11-30-plain-vite-runs-the-model-worker-beside-the-site.md`.
- A link's target inside a frozen decision may be repaired.
- Frontmatter is read with the YAML reader of `documents-graph` step 1; a list under a key is a list.

## Acceptance

- [x] On a branch, changing the Answer of a decision `main` holds as answered fails `bun run beep docs check` with the
      file, the line and the way to supersede it; adding a key the Decision schema declares and `main` lacks, other than the five who-chose fields and `confirms`, does not; correcting a link's target
      does not.
- [x] A new decision's `supersedes:` naming a file that is not a decision fails the check; naming one part of a
      decision is accepted.
- [x] `bun run beep decisions supersede` (or the name step 1 gives it) writes `superseded_by:` into the old file,
      and the check fails when that key and the new file's `supersedes:` disagree.
- [x] `rg '^superseded_by:'` finds every superseded decision without running a command.
- [x] The test of the freeze holds fixtures for the nine edits made to decisions on `main` after they landed, and
      refuses each.
- [x] Both copies of `ADR-FORMAT.md`, `explorations/README.md` and `CLAUDE.md` no longer tell a writer to edit an
      old decision.
- [x] `bun run beep decisions list --against <packet>` (or the name step 2 gives it) prints the decisions taken
      against the recommendation, with those it cannot tell listed as unknown.
- [x] The choices made under delegation that Benjamin has not confirmed can be printed by one command.

## Open, Benjamin's

Answered on 2026-12-03 as the goals began: the freeze covers every decision, the 83 product decisions of the root
and the 26 filed under goals included
([decision](../../explorations/knowledge-format/decisions/2026-12-03-the-freeze-covers-every-decision.md)); a
decision superseded whole reads `state: superseded` and one superseded in part stays `answered`
([decision](../../explorations/knowledge-format/decisions/2026-12-03-a-superseded-decisions-state.md)); who chose,
the options, the recommendation and the answer are fields a new decision must carry
([decision](../../explorations/knowledge-format/decisions/2026-12-03-who-chose-is-fields-on-a-new-decision.md)).

The fields are `chose`, `asked`, `options`, `recommended` and `answer`
([decision](../../explorations/knowledge-format/decisions/2026-12-03-the-who-chose-fields.md), step 2), and Benjamin's confirmation of a delegated choice is
a new decision with `confirms:` ([decision](../../explorations/knowledge-format/decisions/2026-12-03-a-confirmation-is-a-decision-with-confirms.md), step 3).
Nothing is deferred.

Step 1's four questions were answered on 2026-12-03: [the freeze skips `governs:`](../../explorations/knowledge-format/decisions/2026-12-03-the-freeze-skips-governs.md), [the four decisions superseded by hand are marked by the command](../../explorations/knowledge-format/decisions/2026-12-03-the-four-hand-marked-decisions-are-marked-by-the-command.md), [an open decision supersedes nothing](../../explorations/knowledge-format/decisions/2026-12-03-an-open-decision-supersedes-nothing.md) and [any link destination may change in a frozen decision](../../explorations/knowledge-format/decisions/2026-12-03-any-link-destination-may-change-in-a-frozen-decision.md). The two sentences written under `supersedes:` while the step was built were [rewritten before the freeze](../../explorations/knowledge-format/decisions/2026-12-03-two-supersedes-sentences-are-rewritten-before-the-freeze.md).

## Decisions

All in [the packet's decisions](../../explorations/knowledge-format/decisions/), one file each. This goal stands on
[a decision is frozen once answered](../../explorations/knowledge-format/decisions/2026-12-03-a-decision-is-frozen-once-answered.md)
and [a link is written once](../../explorations/knowledge-format/decisions/2026-12-03-a-link-is-written-once-at-the-end-that-asserts-it.md).
A step that meets a new question writes it there.

## Closing note

An answered decision keeps its original answer. A later decision records a change of mind with `supersedes`,
or confirms a delegated choice with `confirms`. The [closing history](history/2026-12-03-close.md) links the
three steps and records how to check those relationships.

Opened from [the packet brief](../../explorations/knowledge-format/BRIEF.md). A decision cannot change once answered; supersession and confirmation are new files. Waits on: `documents-graph` 1.

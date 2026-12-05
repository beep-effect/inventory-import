---
type: Exploration
title: Change taxonomy
description: Names and a closed vocabulary for CI jobs, pull requests and commits, so the history can be queried, fed to a knowledge base and later read by a change ontology that runs only the checks a change needs.
status: active
stage: research
next: The CI job naming round, and the change-class list from a census command over history.
---

# Change taxonomy

Benjamin asked for stricter naming for CI jobs, pull requests and commits, with a concept for every kind of change,
so the git data reads well, can be searched and queried, and can later feed a knowledge base and a change ontology
that picks the minimum checks, as beep-effect's ten-minute-certainty work does ([capture](CAPTURE.md)).

| Report | Headline |
| --- | --- |
| [01 What the history says](research/01-what-the-history-says.md) | 3,680 commits, 99.4% conventional, but 182 scopes mixing places, kinds and goals; branch commits stay on `main`; no label or job name classifies anything; beep-effect's lesson is to derive the class from the diff and its consumers. |
| [02 Pull request taxonomy, divergent run](research/02-pull-request-taxonomy-ideation.md) | Labels as marks computed by CI; the author's type checked against the derived profile; typed lineage for trials, retries and reverts. |
| [03 Commit taxonomy, divergent run](research/03-commit-taxonomy-ideation.md) | Trailers as the schema; scope as a key into the workspace graph with the kind of change in its own field; the merge commit as the record, notes for history; commitlint's parser inside a beep command. |

## Decisions

All four answered by Benjamin on 2026-12-04, each as recommended.

- [What checks a commit message](decisions/2026-12-04-the-commit-check-is-a-beep-command.md)
- [Scope says where; a trailer says what kind](decisions/2026-12-04-scope-says-where-a-trailer-says-what-kind.md)
- [Labels are computed marks](decisions/2026-12-04-labels-are-computed-marks.md)
- [Which commit carries the record](decisions/2026-12-04-the-merge-commit-is-the-record.md)

## Questions not yet run

- **CI job names.** Job ids are short words (`rest`, `web`, `model`), names are house-voice sentences, and the two
  required contexts are matched by name. Should a job's id be a key in the same vocabulary (lane, change class) and
  its name stay prose? A rename of a required job is a ruleset change.
- **The change classes themselves.** The list of `Change-Class` values, and how it maps onto check lanes, is the seed
  of the change ontology; it wants a census command over history before a list is written.
- **Breaking changes.** No commit in 3,680 uses `!`, though schemas and contracts changed. What counts as breaking in a
  repository with no published packages?

## Trail

- 2026-12-04: packet opened from Benjamin's request. Census of `main` (report 01), beep-effect's
  ten-minute-certainty, operational-ontology, time-to-certainty and route-soundness-repair packets read. Two `/adhd`
  runs, five isolated frames each, top three deepened (reports 02 and 03). Four decisions opened.
- 2026-12-04: the four answered as recommended: a beep command with commitlint's parser checks commits; scope
  names a place and a `Change-Class` trailer the kind; labels are marks CI computes; every commit stays and the merge
  commit carries the record.

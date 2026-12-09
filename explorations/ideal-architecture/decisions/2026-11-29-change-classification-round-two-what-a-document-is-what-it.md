---
type: Decision
title: "change classification, round two: what a document is, what it still runs, which jobs skip, and the goal"
date: 2026-11-29
state: answered
superseded_by:
  - "explorations/check-selection/decisions/2026-12-05-a-law-runs-when-its-inputs-changed-and-file-laws-by-file#a documents-only change runs every root law"
---

Question: when a pull request changes only documents, what still runs; what counts as a document; which jobs may be
skipped on a code change that does not reach them (medians: slow 331 s, prove 318 s, fold 288 s, rest 276 s, verify
199 s, web 173 s, reason 58 s); and where does the work live?
Answer: I chose each; the agent recommended the same each time.

- A documents-only pull request runs every `//#` root law and no package task: no package `check`, `lint`, `test` or
  `build`, and none of web, slow, the proofs or reason. Nothing a document can fail is skipped, and there is no
  subset of laws to keep correct. Rejected: only the laws whose inputs name documents, one more table that can
  drift; the whole `rest` job, which saves about half.
- A document is a file under `docs/`, `goals/` or `explorations/`, or a markdown file at the root, that is not
  code-shaped (no script, manifest or configuration file) and that no package task reads as an input; a test
  regenerates that last list from `turbo.json` and the test sources. Markdown inside `packages/` and `apps/` is code.
  A path the table does not know is code. Rejected: any markdown anywhere; `scratchpad/` as not-code (no merged pull
  request in the last 60 was scratchpad-only).
- On a code change every job but `rest` may be skipped when the diff does not reach its subject workspaces: web,
  slow, prove, verify, fold and reason, as `two-reviewers` is today. `rest` always runs, with turbo narrowing inside
  it. Rejected: the three proofs only; no per-job skip until the documents path has run a while.
- The work is a goal of its own, [change-classification](../../../goals/change-classification/SPEC.md), opened by this
  decision with no brief; ci-speed closes on its own terms with a line pointing here. Rejected: more steps on
  ci-speed; an exploration first.

Reverse: for a job, drop its subjects and its `if:` so it runs on every code change; for documents, empty the
pattern table, and every pull request counts as code.

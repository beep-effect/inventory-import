---
type: Decision
title: "Merge-queue ChangeRecord lives in git notes with commits record fallback"
date: 2026-12-16
state: answered
decides: goals/commit-record#5
chose: benjamin
asked: dialog
options:
  - "Keep merge commits as-is and write the rendered ChangeRecord to git notes on each merge commit (with commits record reconstruction as fallback) — matches the 2026-12-04 decision's fallback clause, gives one durable record per first-parent merge without changing merge method, and supports clean history backfill."
  - "Read directly from branch commits via beep commits record --trailers <merge-sha> (no git notes) — zero extra refs or post-merge writes and works on existing merges immediately, though git log --format='%(trailers)' on merge commits stays empty."
  - "Switch main's merge queue to squash merges carrying rolled-up trailers — puts trailers directly in git log -1 --format='%(trailers)', at the cost of losing per-step branch commits and superseding the 2026-12-04 decision."
recommended: "Keep merge commits as-is and write the rendered ChangeRecord to git notes on each merge commit (with commits record reconstruction as fallback) — matches the 2026-12-04 decision's fallback clause, gives one durable record per first-parent merge without changing merge method, and supports clean history backfill."
answer: "Keep merge commits as-is and write the rendered ChangeRecord to git notes on each merge commit (with commits record reconstruction as fallback) — matches the 2026-12-04 decision's fallback clause, gives one durable record per first-parent merge without changing merge method, and supports clean history backfill."
---

# Merge-queue ChangeRecord lives in git notes with commits record fallback

## Question

[Commit-record's interim report](../../../goals/commit-record/history/2026-12-15-report.md) found that GitHub's merge
queue left `git log -1 --format='%(trailers)'` empty on all 214 first-parent merges while
`bun run beep commits record --trailers <sha>` recovers trailers from branch history. Per
[SPEC Acceptance #5](../../../goals/commit-record/SPEC.md) and
[Which commit carries the record of a landed pull request](2026-12-04-the-merge-commit-is-the-record.md), where should
the landed change record live?

## Answer

Benjamin chose "Keep merge commits as-is and write the rendered ChangeRecord to git notes on each merge commit (with commits record reconstruction as fallback)"; the agent recommended the same (dialog, 2026-12-16).

## Rationale

This activates the git-notes fallback clause already recorded on 2026-12-04: merge commits keep per-step branch history
intact, each first-parent merge gains one durable `ChangeRecord` note that supports clean history backfill, and
`commits record` reconstruction remains available as fallback.

## Rejected

- Reading directly from branch commits without git notes: leaves merge commits without an attached record.
- Switching the merge queue to squash merges: drops per-step branch commits and supersedes the 2026-12-04 decision.

## Reversing it

Record a new answered decision that supersedes this one before changing where `beep commits query` or merge-record
writes store landed change records.

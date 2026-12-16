---
type: Decision
title: Migrate owned workspaces in batches and block subsequent drift
date: 2026-12-15
state: answered
chose: benjamin
asked: dialog
options:
  - "Migrate all owned workspaces in reviewed batches, then block drift repo-wide. Report vendor issues separately"
  - "Enforce new and touched workspaces only, leaving older differences until those packages change"
  - "Report differences without blocking CI until a later decision"
recommended: "Migrate all owned workspaces in reviewed batches, then block drift repo-wide. Report vendor issues separately"
answer: "Migrate all owned workspaces in reviewed batches, then block drift repo-wide. Report vendor issues separately"
---

## Question

How should enforcement roll out?

## Answer

Migrate all owned workspaces in reviewed batches, then block drift repo-wide. Report vendor issues separately.

## Rationale

Benjamin chose the recommendation. Preview all changes, separate mechanical repairs from ambiguous edits, and apply the same policy at creation and in CI. Touch-only leaves old differences indefinitely and reporting alone cannot prevent regression.

## How to reverse

Return the new gate to reporting while fixing policy defects. Preserve the existing public-surface checks.

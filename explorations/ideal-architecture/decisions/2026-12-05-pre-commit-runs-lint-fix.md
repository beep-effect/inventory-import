---
type: Decision
title: "A pre-commit hook runs lint:fix on the staged files"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Pre-commit, fix and re-stage"
  - "Pre-commit, check only"
  - "Claude edit hook only"
  - "Both pre-commit and edit hook"
recommended: "Pre-commit, fix and re-stage"
answer: "Pre-commit, fix and re-stage"
---

Where should the repository run `lint:fix` without being asked?

I chose a pre-commit hook that runs it on the staged files and adds the fixes to the same commit. Until now nothing ran it: the pre-commit hook only regenerated the merge pages during a merge, and the pre-push hook only checks (and the compute hold has every push made with `--no-verify`). A pull request failed `imports:check` on two aliases `laws imports --write` would have rewritten.

A commit hook covers every harness and every person, costs a few files' worth of work, and still runs while pushes skip their hook. A check-only hook would refuse what it could repair. A Claude Code edit hook alone would leave Codex, Cursor, Junie and commits made by hand unfixed.

To change this rule, record a superseding decision.

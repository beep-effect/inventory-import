---
type: Decision
title: "the tags, refs and try checks stay as written"
date: 2026-12-03
state: answered
---

Lines 14 and 15 of `DECISIONS.md`'s "Known wrong or missing", in step 9 of this goal. Asked by dialog through the
orchestrator, the recommended option first.

**Question:** `tags:check`, `refs:check` and `try:check` still crash on a file built to kill the parser behind text
their scan misreads, and `try:check` misses a `try` in a few kinds of doc-comment example that are not modules by
themselves. Accept both, change the standard, or fix both?

**Answer:** I chose to accept both as written; the agent recommended the same.

**Why:**
- Line 14 fails closed: the check fails on such a file, never passes it.
- Line 15 misses only code inside doc comments, which never runs, and `docs/standards/no-try.md` names every shape it
  misses.
- Rejected: change the standard to refuse an example that is not a whole module, uses an unlisted fence language or
  is an indented block. It closes line 15 but rewrites existing examples for code that never runs.
- Rejected: fix both. Line 14 needs a second scan that agrees with the parser on where a regular expression starts,
  which costs more than the gap is worth.

**Where:** `docs/standards/no-try.md`, the shapes it names; `goals/atoms/PLAN.md`. Rows 14 and 15 of
[step 9](../PLAN.md#step-9-known-wrong-or-missing).

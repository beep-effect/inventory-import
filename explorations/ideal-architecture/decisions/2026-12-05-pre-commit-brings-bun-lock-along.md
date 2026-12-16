---
type: Decision
title: "The pre-commit hook brings bun.lock along with a staged package.json"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Hook plus CI check"
  - "Pre-commit hook only"
  - "CI check only"
recommended: "Hook plus CI check"
answer: "Hook plus CI check"
---

How should the repository keep a stale `bun.lock` off `main`?

I chose both: the pre-commit hook rewrites `bun.lock` when a package.json is staged and adds it to the commit, and CI's
`lockfile:check` stays the check. `main` reached a `bun.lock` without the `jose` that
`packages/drivers/better-auth/package.json` asks for, so `bun install` after a pull changed a file. CI's
`bun install --frozen-lockfile` accepted that lockfile (bun 1.4.4), and `lockfile:check` caught it, but the change
landed by an admin bypass over a red run.

The hook (`bun run beep deps lockfile --staged`, beside `lint fix --staged` in `lefthook.yml`) runs
`bun install --lockfile-only`, which writes only the lockfile in about 20 ms. It leaves a merge being committed and a
`bun.lock` with unstaged changes of its own alone, and never refuses a commit. A hook alone misses a commit made with
`--no-verify` or on GitHub; a check alone refuses what one command repairs.

To change this rule, record a superseding decision.

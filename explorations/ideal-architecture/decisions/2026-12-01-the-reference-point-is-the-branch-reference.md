---
type: Decision
title: "The reference point is the branch `reference`"
date: 2026-12-01
state: answered
---

Step 4 of [reference-grade](../../../goals/reference-grade/PLAN.md) gives the repository a reference point: the commit
another project's agent reads this repository at, which only a passing push run of `main` moves, and which a ruleset
keeps everyone else from pushing. Asked by dialog on 2026-12-01. I chose; the agent recommended the same.

- Question: what form does the reference point take?
- Answer: "Branch `reference` (Recommended)". `refs/heads/reference`, moved forward only, by a push that is never
  forced, from `reference.yml` after CI passed on a push to `main` (`bun run beep ci reference <commit>`). `git fetch`
  brings it to every clone as `origin/reference`, and another project's agent clones it with `git clone -b
  reference`. The ruleset "reference point" in `packages/infra/src/GitHub.stack.ts` refuses its creation, update,
  deletion and rewrite to everyone, an admin too; GitHub Actions is its one bypass.
- Rejected: a moving tag `reference` (a tag is expected never to move, and a clone that has it keeps the old commit
  until `git fetch --force --tags`); a new tag for each passing run (a tag on every merge, and the newest one must be
  looked up).
- Where: `packages/tooling/tool/cli/src/commands/Ci/` (`ci reference`), `.github/workflows/reference.yml`,
  `packages/infra/src/GitHub.stack.ts` (the ruleset; its deploy is mine), `README.md` and `docs/reference.md`.
- Reverse: delete `reference.yml` and the ruleset, deploy the stack, and delete the branch.

Superseded in part on 2026-12-03: the ruleset refuses only deletion and rewrites, with no bypass ([the reference
point moves forward only](2026-12-03-the-reference-point-moves-forward-only.md)).

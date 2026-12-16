---
type: History
title: The workflow-fingerprints law
description: The first part of step 2, a law in the check that refuses a workflow file whose fingerprint in the pre-push plan is stale, what it was shown to do, and what of step 2 is left.
date: 2026-12-04
---

# The workflow-fingerprints law

## What it mends

The pre-push hook holds a SHA-256 of each file under `.github/workflows` and refuses a push when one differs, so
that a workflow is not changed without its jobs being read against the hook's plan. Nothing else held the two
together. On 2026-12-04 pull request 1043 changed `ci.yml` and not its fingerprint, passed its own checks and
merged, and every later push from every session was refused in four seconds until pull request 1064 wrote the
line.

## What was built

`bun run beep laws workflow-fingerprints`, the task `workflow-fingerprints:check` of the CLI, a root law of every
tier of the check and of CI's laws job. It reads the workflow files through the function the hook reads them
through, so the two cannot disagree, and refuses a changed file (naming the hash to write), a file the plan does
not name, and a planned file that is gone. The table moved from the hook's plan into its own data file. The hook
now names every drift at once, where it stopped at the first.

The task is cached: it reads no git and no main. The hash experiment, both ways, with
`turbo run @beep/repo-cli#workflow-fingerprints:check --dry=json`: a byte added to `ci.yml` changed the task's hash
(`6c2e155b…` to `64ae55e3…`), and a change to `docs/index.md` did not.

## What was shown

- On the clean tree the law printed OK for the 5 workflow files. With `# probe` appended to `ci.yml` it printed
  FAIL, named the file, the planned hash and the hash to write, and exited 1.
- A test holds the case of pull request 1043 on a fixture: the hook's own function fails on the same drift the law
  reports, naming the same file and hash.
- `bun run check:changed` passed on the lane.

## Not shown

- The hook itself, end to end, refusing a push on a drift: only its function was run, on fixtures.
- CI's laws job running the new task: it rests on the test of the root laws' list until the pull request's own run.

## Left of step 2

The hook's clean-up of its clones, folders and refs, the clones on disk and never on a tmpfs, ending turbo's whole
process group, and a passed push that lands. They wait for step 1's recorder and step 3, which change the same
files.

## The whole check refuses a stale fingerprint

On December 5 a hosted run took main at `742e49ecc` and, on a commit `7d2d2ba05` that changed `ci.yml` and nothing
else, ran the ordinary `bun run check --continue --summarize`. Turbo ran `@beep/repo-cli#workflow-fingerprints:check`
as a cache miss, and the law printed FAIL, naming `.github/workflows/ci.yml`, the planned hash `0ea07cd6…` and the hash
to write, `aa093e23…`, and exited 1; `bun run check` exited 2. The control on the unchanged main printed OK for the 7
workflow files. [Hosted run](https://github.com/beep-effect/inventory-import/actions/runs/47526034605/job/145692675773)

Not shown by that run: the job itself was marked failed, because its last step looked for the task in a run summary
under the head's SHA and found none; the law's line and the check's exit are read from its log, kept with the run's
artifacts. Nineteen other tasks failed in the same check, on the red main of that hour (`browserAccounts.ts` types and
root laws), so this run shows the law failing the check, not a check that failed for it alone.

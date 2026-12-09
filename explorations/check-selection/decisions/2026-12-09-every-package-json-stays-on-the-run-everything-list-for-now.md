---
type: Decision
title: "Every package.json stays on the run-everything list until a wider replay reads 0"
date: 2026-12-09
state: answered
chose: orchestrator
asked: delegated
decides: goals/check-selection#4
options:
  - "Keep it on the list, replay wider"
  - "Ship it now, the red read as a flake"
  - "Keep it on the list for good"
recommended: "Keep it on the list, replay wider"
answer: "Keep it on the list, replay wider"
---

# Every package.json stays on the run-everything list for now

## Question

Should a workspace's `package.json` stop running every job, and run only that workspace and its dependants?

Built that way, the narrowing replayed over the latest 100 merged pull requests (#1353 to #1450, 300 commits with
checks) to 1 red skipped: `two-reviewers` on #1341 at `16d0dc84`, a browser `waitFor` timeout on a change that
reached `@beep/app-map` alone, which `two-reviewers` does not test. The next commit changed two app-map files and
passed.

## Answer

The orchestrator chose "Keep it on the list, replay wider" while Benjamin had delegated the night's decisions; the
agent recommended the same (2026-12-09).

Every `package.json` runs every job, the root's first. The narrowing is replayed over `--last 200`, and ships as a
separate change only when both hold:

- a rule, not a reading by eye, shows the red on #1341 is a flake, so that the replay reads 0;
- the nightly backstop is in `main`.

## Rationale

The goal's first promise is that no skip hides a red, and the step's bar is that `check replay` reads 0. Reading
one red as a flake by hand to pass the replay is the exception that bar exists to refuse. Until then it costs about
25 more runs each of `web` and `prove` in 300.

## Options

- **Keep it on the list, replay wider.** No skip rests on a judgement; the saving waits.
- **Ship it now, the red read as a flake.** About 25 more skips each of `web` and `prove` in 300, on one hand-read
  red.
- **Keep it on the list for good.** The saving is given up.

## How to reverse it

A new answered decision that supersedes this one, and the manifests' rule in `CheckProfile.schema.ts`.

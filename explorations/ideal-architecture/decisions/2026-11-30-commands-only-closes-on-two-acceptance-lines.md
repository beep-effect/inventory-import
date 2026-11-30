---
type: Decision
title: "commands only: the goal closes on its two open acceptance lines, the command tests' gap recorded and two red merges noted"
date: 2026-11-30
state: answered
---

Step 8 of `goals/commands-only` walked the SPEC's acceptance and found two lines not met. Pull request 357 adds a
`Command.runWith` test, read through `TestConsole`, for every ported command that had none, but a few cases are in no
test: `journey grid-keys`' 96 passing lines and its 4 planted wrong ones, `journey two-reviewers` passing and failing
with 6 differences (both need Chromium and a dev server), `reason` passing (Java 17 and ROBOT), `hook defaults` and
`hook idioms` refusing a file of this checkout in-process (held by relaying another checkout's program), Lighthouse's
real scores, `dev https` answering, and a telemetry stack that never answers. And two waves merged red: pull request
236 and pull request 310. Two questions. I chose; the agent recommended the same.

- Does "each ported command has a `Command.runWith` test" count as met? Options: "Met, gap recorded (Recommended)";
  "Add a stand-in browser"; "Slow tests for them". Answer: met, with pull request 357. The plan names the cases no
  test holds, and what holds them instead: the journeys by their own CI jobs (`grid:keys` in "Slow tests and the
  data grid", `two-reviewers -- --expect former` in "Two reviewers on one draft"; neither job plants a failure),
  `reason` by its task in `bun run check:full` and CI's job "The reasoner on the vocabulary". No stand-in browser and
  no slow tests are added.
- Does "CI passes on the pull request of each wave" hold the goal open? Options: "Close, noted as it happened
  (Recommended)"; "Keep the goal open". Answer: close it, and the closing note says which two merged red and what
  fixed each: 236 failed `dual:check` on a test of `packages/review` it did not touch, fixed on `main` by pull request
  243; 310 merged on my admin bypass before its checks ended, failed `PatchMutants.test.ts` on CI's Node 22, and pull
  request 342 fixed it. The goal is done once 342, 357 and step 8's pull request are in `main` and CI passes on them.

Rejected:

- A stand-in browser: a second, fake Chromium to keep in step with the real one, for cases the journeys' CI jobs
  already run on every pull request that touches them.
- Slow tests for the journeys and the reasoner: they would start Chromium, a dev server or Java in the test run, the
  cost the slow lane exists to keep down, for what CI already runs.
- Keeping the goal open: no work is left that would make the two red runs pass; both were fixed on `main` after they
  merged.

Reverse: untick the two lines in `goals/commands-only/SPEC.md`, set its `status` back to `active` and step 8 to
`doing`, and add the step the chosen option names (a stand-in browser, or slow tests for the journeys and `reason`).

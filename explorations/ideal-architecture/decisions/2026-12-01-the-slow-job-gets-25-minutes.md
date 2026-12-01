---
type: Decision
title: "The slow tests' CI job gets 25 minutes"
date: 2026-12-01
state: answered
---

Asked by dialog on 2026-12-01, while `main` was red with no test failing. `ci.yml`'s job "Slow tests and the data
grid" had `timeout-minutes: 15`, and the app's slow tests alone took 14 min 47 s at `7109c39a` (about 11.5 minutes
earlier the same day, before more slow tests landed). All 198 passed; GitHub then cancelled the job before the data
grid ran, and the summary job "Check, test and build" failed with it. #464's own run was cancelled the same way.

- Question: how is the slow job brought back under its limit?
- Answer: "Raise it to 25 min (Recommended)". I chose; the agent recommended the same. One line in `ci.yml`, in a
  pull request of its own that names the job it mends.
- Rejected: splitting the job in two (the app's slow tests, then the data grid and `test:live`), which is faster on the
  clock but a larger change and may need the list of required checks changed; and leaving `main` red until whoever
  owns CI speed decides.
- Where: `.github/workflows/ci.yml`, the `slow` job.
- Reverse: lower the limit again once the job is split or its tests get faster.

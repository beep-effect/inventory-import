---
type: Decision
title: "The pre-push hook runs the static reference's browser test too, measured first"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "In the hook, measured first"
  - "Leave it to CI"
  - "In the hook only when docs change"
recommended: "In the hook, measured first"
answer: "In the hook, measured first"
---

I chose to keep the hook's rule whole: it runs every check that pull request CI runs and that can run on the
workstation. Pull request 1087 adds `bun run --cwd apps/docs test:reference` to CI (Chromium reading the built
reference pages); it needs nothing from GitHub, so the hook gains a step for it under CI's own condition. The
agent recommended the same.

Before it merges, the step is run once on the workstation and its time and memory are written in the pull
request: the hook already takes about 37 minutes and peaks at 14.5 GiB, and this is weighed against that, not
taken blind.

Turned down: leaving the test to CI, which would be the first check kept out of the hook though it runs locally,
so a break in the reference pages would show only after the push. Also turned down: running it only when the
push changes the docs app or what the reference is generated from, because the hook's plan would then differ
from CI's condition and the rule for "changes the reference" would have to be written and held.

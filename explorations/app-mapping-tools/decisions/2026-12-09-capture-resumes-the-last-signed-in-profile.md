---
type: Decision
title: "Resume my sign-in, test alone"
date: 2026-12-09
state: answered
decides: goals/app-mapping-tools#24
chose: benjamin
asked: dialog
options:
  - "Resume my sign-in, test alone"
  - "Test alone, then one code"
  - "Hold for today"
recommended: "Resume my sign-in, test alone"
answer: "Resume my sign-in, test alone"
---

# Resume my sign-in, test alone

I chose; the agent recommended the same.

Every `map capture` run opened a fresh browser profile, so every attempt at a target's signed-in walk asked me to sign
in again. With an emailed code, a few restarts reached the auth provider's limit on code requests. An auth provider's
session usually outlives one run (seven days by default for the one in use), and its short session token refreshes
itself.

- `map capture --resume <run>` starts from the profile an earlier run of the same target left, named by its run
  folder (no run records yet whether its sign-in held, so the run is named, not guessed): the tool copies that
  profile into the new run's folder, inside the target's raw folder, and launches it under the same guard and lock.
  Nothing is typed and nothing new is signed into.
- If the copied session has ended, the capture falls back to the on-screen sign-in, as without `--resume`.
- The agent may use it while I am away to test what happens after landing, and asks me to sign in only when the
  session is gone.

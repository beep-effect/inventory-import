---
type: Decision
title: "The guard also watches the bun run above the CLI"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Watch the launcher too"
  - "The CLI only"
recommended: "Watch the launcher too"
answer: "Watch the launcher too"
decides: goals/check-footprint#2
---

I chose that the guard, which ends a check's or a push's processes when their owner is killed outright, treats the
`bun run` that started the CLI as a second owner: when the CLI's parent is a `bun run`, the run is ended when either
of the two dies. The agent recommended the same.

The guard as first built watched only the CLI process. A person who kills "the check" with `kill -9` usually kills
the command they typed, the outer `bun run check`, one level above that CLI; the CLI then lives on and the run goes
to its end, as before the guard. The goal asks that a check or a push killed with `kill -9` leaves no turbo, Vitest
or workerd process after a minute, and I read that as the command a person kills.

The launcher is one more identity the guard proves, by pid and start time, before it sends any signal. Killing
`git push` or lefthook, further up, is still not covered, and the documents say so. No data of the app is touched.

Turned down: the CLI as the only owner, with the goal's line read as the CLI's process.

---
type: Decision
title: "The old hook's idle clones are removed with the tool, once it is in main"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "With the tool, later"
  - "The two old ones now"
  - "All three now"
  - "Leave them"
recommended: "With the tool, later"
answer: "With the tool, later"
decides: goals/check-footprint#2
---

I chose that the clones the pre-push hook left before leases are removed with `bun run beep ci leftovers --remove`,
once the pull request that builds it is in `main` and no pre-push hook is running, and that nothing is removed by
hand before then. The agent recommended the same.

Three such clones lay idle in the agents' temporary folder when I was asked: 2.7 GiB each, two about nine hours old
and one an hour and three quarters old, no process working inside any, all three clones of this repository made by
its hook. Two more held the running pushes of other sessions. `/home` was 94% full with 231 GiB free. They are
throwaway checkouts and hold no data of the app.

The tool removes only what proves it is this repository's hook's, that no process has open, while no other pre-push
hook runs, and in which nothing was touched for two hours; it lists what it kept. That is the proof I want for each
removal, in place of a check made by hand at one moment.

Turned down: removing the two old ones by hand at once, removing all three, and leaving them where they are.

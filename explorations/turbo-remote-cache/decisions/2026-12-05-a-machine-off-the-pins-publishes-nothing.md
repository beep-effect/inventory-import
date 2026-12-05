---
type: Decision
title: "A machine whose Node or Bun differs from the pins reads the cache and publishes nothing"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Read the cache, publish nothing, say so"
  - "Refuse to run turbo until it matches"
  - "Publish anyway"
recommended: "Read the cache, publish nothing, say so"
answer: "Read the cache, publish nothing, say so"
---

Question: every task's hash holds the pin files, `.tool-versions` (Node 22.23.4) and `.bun-version` (1.4.4), and not
the runtime that ran the task. beep-worker runs Bun 1.4.2 and tom-pc-1-wsl Node 24.22.1
([the probe](../research/01-current-state.md)), so a result made there would be published under the pinned hash
and replayed by CI and the other machines. What does a run do on a machine off the pins?

Answer: it reads the cache, publishes nothing and says so. The run replays what others published, writes only its
local cache, and prints one line naming the version that differs. `bun run beep cache status` shows it too.
"I chose; the agent recommended the same."

Rationale: nothing made on another runtime reaches CI, and the machine still gains from the cache. Rejected:
refusing to run turbo until the toolchain matches, which also stops the local-only work that runs today;
publishing anyway, which leaves `main`'s forced run as the only guard.

Reverse: the runner stops comparing the versions and writes whenever the machine's token allows.

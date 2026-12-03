---
type: Decision
title: "the identity goal's sweeps merge through the gate when green; steps 1, 2 and 30 wait for Benjamin"
date: 2026-12-03
state: answered
---

Raised by the review of the draft plan: `goals/README.md` asks a plan to name every step that is Benjamin's, and
merging a pull request is his unless he says otherwise. He was asked by dialog, with the recommended option first,
and chose it.

- Question: may the goal's pull requests merge through the gate when green?
- Answer: "Sweeps yes, the rest mine (Recommended)". Each of the 27 one-package sweeps merges with
  `bun run beep pr merge <n> --wait --head <sha>` when its checks are green at the pushed head. Steps 1 (the
  package), 2 (the law, the fix and the kernel) and 30 (the close) hand back their pull request's address and wait
  for him.
- Rationale: a sweep is one package, mechanical, with what a person wrote listed in its body; the three others add
  a package, a law every package is held to, and delete the vendored one. Nothing in any of them deploys.
  Rejected: "Every one" (he reads the package, the law and the close only after they land) and "None" (each
  sweep's branch ages while `main` moves under it).
- Reverse: a sweep hands back like the others.

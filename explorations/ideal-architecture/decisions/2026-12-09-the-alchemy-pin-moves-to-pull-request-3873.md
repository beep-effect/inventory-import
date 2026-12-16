---
type: Decision
title: "The Alchemy pin moves to pull request #3873's head, 62821d8, for `@alchemy.run/ontology`"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Pin 62821d8 now"
  - "Wait for upstream"
recommended: "Pin 62821d8 now"
answer: "Pin 62821d8 now"
governs:
  - vendor/alchemy/sources.json
---

[alchemy-run/alchemy#3873](https://github.com/alchemy-run/alchemy/pull/3873) ("feat(ontology): classes and
properties over a Domain model") is open, and its head `62821d8` (2026-12-07) is the only build of
`@alchemy.run/ontology`. The agent-memory and ontology work needs that package offline before it starts. The head
branched from `main` before the pin then held, `bd9d55b`: it is 81 commits ahead of it and 15 behind. None of the 15
adds a block the code here imports. Among them are fixes to Cloudflare queue consumers, the CLI's read-only state store,
the sql migrations layout check and a dispatch-namespace Worker's removed secrets. One question. I chose; the agent
recommended the same.

- Pin to the pull request's head anyway? Options: "Pin 62821d8 now (Recommended)"; "Wait for upstream". Answer: the
  whole package set moves to `62821d8`, one coherent build, with `@alchemy.run/ontology` added as a root. The 15
  commits of `main` come back with the next `repin main` once #3873 has merged, or with a repin of the pull request
  after `main` is merged into it.

Rejected:

- Waiting for upstream to merge `main` into #3873, or to merge it: the ontology work would wait on a maintainer's
  timing.

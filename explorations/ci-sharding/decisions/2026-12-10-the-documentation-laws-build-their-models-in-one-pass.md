---
type: Decision
title: "The documentation laws prepare package fingerprints, models and link targets in one shared TypeScript pass"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Build docs:model in one shared TypeScript pass"
  - "Split own-package doc-findings from doc-links"
  - "Leave laws-documentation as-is and log as follow-up"
recommended: "Build docs:model in one shared TypeScript pass"
answer: "Build docs:model in one shared TypeScript pass"
decides: goals/ci-plan#4
superseded_by:
  - "explorations/ci-sharding/decisions/2026-12-24-companion-runner#declining a second runner for the companion comparison"
  - "explorations/ci-sharding/decisions/2026-12-24-one-process-checks-every-packages-documentation#a cache entry for each package"
---

Benjamin chose "Build docs:model in one shared TypeScript pass"; the agent recommended the same.

Batch merge PR `#1594` added 21 TypeScript workspaces to `main`, raising `@beep/repo-cli#doc-ledgers:check` from 150
tasks (`394 s` wall, `1,231 s` CPU on forced `merge_group` run `48462081296`) to 213 tasks (`70` packages with
`tsconfig.json`). On `#1594`'s forced `merge_group` run `48489086749` (job `148955565602`), `"The documentation laws"`
took `517 s` (`484.8 s` turbo, `1,647 s` CPU, `5.2 GiB` peak private RAM). Log timestamps showed ~442–446 s spent across
70 `doc-inputs` and 70 `docs:model` processes, each starting TypeScript cleanly from disk, followed by `38 s` for all
70 `doc-findings` tasks and `doc-ledgers:check` combined.

What was chosen:

- Step 4 reopens for a fourth cut so `"The documentation laws"` stays under the 8-minute ceiling on forced
  `merge_group` and nightly runs.
- `@beep/repo-cli#doc-workspace-inputs` compiles each package once in a shared compiler session and writes each
  package's `.data/docs/model.sha256`, `.data/docs/model.json`, and `.data/docs/targets.json` when not already current
  on disk, while `docs:model` depends directly on `@beep/repo-cli#doc-workspace-inputs` and preserves Turbo's per-package
  cache outputs without adding a runner.

Not chosen:

- **Split own-package doc-findings from doc-links.** Adds a second runner to `"The documentation laws"` and leaves the
  140 redundant TypeScript compiler startups in place.
- **Leave laws-documentation as-is and log as follow-up.** Leaves a forced `merge_group` partition above 480 s while the
  redundant compiler starts can be removed directly.

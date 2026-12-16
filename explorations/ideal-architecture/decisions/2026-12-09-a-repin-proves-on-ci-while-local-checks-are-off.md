---
type: Decision
title: "A repin runs its downloads and installs here and leaves its proof to CI while local checks are off"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Installs here, proof on CI"
  - "One-time carve-out: run all"
recommended: "Installs here, proof on CI"
answer: "Installs here, proof on CI"
governs:
  - packages/tooling/tool/cli/src/commands/Alchemy/AlchemyRepin.task.ts
---

On 2026-12-09 at 20:25Z Benjamin stopped local checks of every kind on every machine (no tests, laws, type-checks,
lint or turbo runs). `beep vendor alchemy repin` always ran `beep patches prove`, which starts vitest, as its step 9,
and `check:full -- --force` as its step 10 unless `--no-full-check` was given. The move to pull request #3873
([its decision](2026-12-09-the-alchemy-pin-moves-to-pull-request-3873.md)) asked for both. One question. I chose; the
agent recommended the same.

- How does the proof run? Options: "Installs here, proof on CI (Recommended)"; "One-time carve-out: run all". Answer:
  `repin` gains `--no-local-proof`, which leaves out steps 9 and 10. Steps 1 to 8 still run here: the downloads
  checked against their hashes, the rewrite, the patches carried, `bun install`, the lockfile's hashes, the README, the
  pin's own check and the install that refuses `pkg.alchemy.run`. CI's root laws run `patches:prove` and the full
  check on the pull request, the branch is pushed with `--no-verify`, and a failure is fixed from the CI logs.

Rejected:

- A one-time carve-out to run every check on DankStation: the compute the rule protects is what that run would spend.

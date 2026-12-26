---
type: Decision
title: "Similar-code review runs in ci.yml's nightly run; Fallow audit stays PR-only"
date: 2026-12-10
state: answered
chose: benjamin
asked: dialog
options:
  - "Run similar-code-review in ci.yml's night; keep fallow-audit PR-only"
  - "Leave both Fallow jobs out of ci.yml's night"
recommended: "Run similar-code-review in ci.yml's night; keep fallow-audit PR-only"
answer: "Run similar-code-review in ci.yml's night; keep fallow-audit PR-only"
decides: goals/check-selection#2
superseded_by:
  - "explorations/check-selection/decisions/2026-12-26-similar-code-is-reported-at-night-and-blocks-nothing#a missing verdict fails the night and blocks merges"
---

Question: When `#1507` moved Fallow into `ci.yml` as plan-gated pull-request jobs, it left a nightly backstop gap
(`fallow.yml`'s nightly similar-code never fails and `fallow-audit` has no nightly run). How should Step 2 handle this?

Answer: Benjamin chose "Run similar-code-review in ci.yml's night; keep fallow-audit PR-only"; the agent recommended the
same (dialog, 2026-12-10).

`similar-code-review` runs on `schedule` and `workflow_dispatch` inside `ci.yml` (whole-tree sliced scan via
`ci similar-code-full` + verdict enforcement via `ci similar-code`), and `night` waits on it so a missing verdict at
night fails the night and blocks merges at the gate. `fallow-audit` stays pull-request-only because it audits a pull
request's diff against `main`.

Reverse: remove `schedule` and `workflow_dispatch` from `similar-code-review` and remove `similar-code-review` from
`night`'s `needs` in `.github/workflows/ci.yml`.

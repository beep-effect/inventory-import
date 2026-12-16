---
type: Decision
title: "Lanes launched while main is red build now and open pull requests after it is green"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Build now, open PRs after green"
  - "Launch only after main is green"
recommended: "Build now, open PRs after green"
answer: "Build now, open PRs after green"
---

Question: do lanes launched while main is red start building now, or wait for a green main?

Answer: I chose to build now and open pull requests after main is green. The agent recommended the same.

Why: the building does not depend on main's state; a pull request does, since its CI runs against main. A lane builds
and commits on its branch, pushes it, and opens its pull request only once main's newest CI run is green; until then
it hands back its branch and head SHA.

Rejected: "Launch only after main is green" idles every lane for as long as the repair takes.

Reverse: record a new decision holding launches until main is green.

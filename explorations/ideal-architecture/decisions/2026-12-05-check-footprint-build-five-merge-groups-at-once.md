---
type: Decision
title: "The merge queue builds five groups at once"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Back to 5"
  - "Keep it at 2"
  - "Set it to 3"
recommended: "Back to 5"
answer: "Back to 5"
decides: goals/check-footprint#11
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-04-check-footprint-how-many-merge-groups-build-at-once"
---

I chose “Back to 5” when ten pull requests were waiting for two build slots. The agent recommended five.
Building five merge groups at once lets more entries advance together. It uses more hosted runners, and a
failure near the front can require more groups to rebuild.

GitHub recorded five concurrent builds on the main ruleset at 04:44:58 UTC on December 5.
[Ruleset history, version 61190107](https://api.github.com/repos/beep-effect/inventory-import/rulesets/28105025/history/61190107)

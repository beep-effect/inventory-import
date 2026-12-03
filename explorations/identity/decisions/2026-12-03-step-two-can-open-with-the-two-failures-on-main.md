---
type: Decision
title: Step two can open with the two failures on main
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - Open with the upstream failures documented
  - Wait for green main
recommended: Open with the upstream failures documented
answer: Open with the upstream failures documented
---

I chose to open the pull request once the identity work is checked if the only failures are the locale-format and
plural-helpers failures already present on main. Link [main's failing run](https://github.com/beep-effect/inventory-import/actions/runs/47168418180)
in the pull request and leave the merge to me. The agent recommended the same.

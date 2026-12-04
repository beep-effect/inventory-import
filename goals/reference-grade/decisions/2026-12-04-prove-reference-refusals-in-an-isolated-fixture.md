---
type: Decision
title: "Prove reference refusals in an isolated fixture"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Isolated fixture (Recommended)"
  - "Live branch proof by Benjamin"
recommended: "Isolated fixture (Recommended)"
answer: "Isolated fixture (Recommended)"
---

GitHub showed that the live `reference` branch had active deletion and rewrite protection with no bypass.
Its rule history had no denied attempts. Benjamin chose to reproduce both denials in a disposable GitHub
fixture with the same active rules and no bypass, and pair the fixture results with the live readback.
The [proof receipt](../history/2026-12-04-reference-ruleset-refusals.md) records both.

---
type: Decision
title: "The pre-push hook never runs wider than the host's budget, alone or not"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "The budget decides"
  - "Keep laws wide when alone"
recommended: "The budget decides"
answer: "The budget decides"
decides: goals/check-footprint#3
---

I chose one rule for the pre-push hook's widths: they are ceilings on what the host's budget file gives, so the
hook never runs wider than the budget says, whether another run is going or not. The agent recommended the same.

On a push with nothing else running, the hook's root laws then run about 3 at a time and not 10, because the
budget file says turbo 4 and a ceiling only lowers. That is an estimated 45 to 70 s more for a lone push, not
measured; step 1's records will say. Raising the number in the budget file speeds every check at once and stays
mine.

Turned down: keeping the laws 10 wide when no other run is recorded on the host. It is a second rule to hold, and
two pushes started in the same second can both think they are alone.

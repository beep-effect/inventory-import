---
type: Decision
title: "Seven cyclomatic and ten cognitive per function"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "7 cyclomatic, 10 cognitive"
  - "8 cyclomatic, 12 cognitive"
  - "6 cyclomatic, 8 cognitive"
recommended: "7 cyclomatic, 10 cognitive"
answer: "7 cyclomatic, 10 cognitive"
decides: "goals/fallow-burndown#2"
supersedes:
  - explorations/fallow/decisions/2026-12-04-fallow-function-maxima
---

# Seven cyclomatic and ten cognitive per function

Benjamin chose the recommended tighter maxima after checking how Fallow scores large tagged-union matches. Apply the limits per function, including handlers. Preserve exhaustive dispatch. At the opening revision 521 functions exceed at least one maximum, compared with 395 at 8 and 12 or 710 at 6 and 8. Revisit the maxima through another decision if reviewed cases warrant it.

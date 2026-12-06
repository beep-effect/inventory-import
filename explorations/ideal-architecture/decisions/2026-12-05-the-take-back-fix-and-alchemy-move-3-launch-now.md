---
type: Decision
title: "The take-back fix and Alchemy move 3 launch now; the other two idle goals stay idle"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Take-back fix and Alchemy move 3"
  - "All four idle goals"
  - "Take-back fix only"
  - "None until main is green"
recommended: "Take-back fix and Alchemy move 3"
answer: "Take-back fix and Alchemy move 3"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-05-the-agent-loop-and-standing-authority-goals-start-now#the agent-loop deploy and the standing-authority runtime proof stay idle"
---

Question: which of the four idle goals launch now?

Answer: I chose the take-back fix and Alchemy move 3. The agent recommended the same. The agent-loop deploy and the
standing-authority runtime proof stay idle.

Why: the take-back fix repairs what a person feels after Confirm, and Alchemy move 3 is the next step of the
architecture's move. Two lanes keep the work in view while main is being repaired; four would crowd the queue of pull
requests waiting on a green main.

Rejected: "All four idle goals" adds two lanes whose work can wait and would only queue behind main. "Take-back fix
only" leaves Alchemy move 3 idle with nothing blocking it. "None until main is green" stops building that does not
depend on main's state (lanes started now build and wait to open pull requests: see
[lanes launched while main is red](2026-12-05-lanes-launched-while-main-is-red-build-now.md)).

Reverse: record a new decision launching or stopping a goal; a goal left idle is launched by its own decision.

---
type: Decision
title: "The agent-loop and standing-authority goals start now"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Both now"
  - "standing-authority only"
  - "agent-loop only"
  - "Neither until main is green"
recommended: "Both now"
answer: "Both now"
supersedes:
  - "explorations/ideal-architecture/decisions/2026-12-05-the-take-back-fix-and-alchemy-move-3-launch-now#the agent-loop deploy and the standing-authority runtime proof stay idle"
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-29-nine-goals-are-finished-and-four-are-dropped#agent-loop starts at its step 3"
---

Question: which of the two idle goals start now?

Answer: I chose both now. The agent recommended the same. That starts [agent-loop](../../../goals/agent-loop/PLAN.md)
at its step 3 and [standing-authority](../../../goals/standing-authority/PLAN.md) at its step 2.

This replaces the part of
[the take-back fix and Alchemy move 3 launch now](2026-12-05-the-take-back-fix-and-alchemy-move-3-launch-now.md)
that kept these two goals idle; its launch of the take-back fix and Alchemy move 3 stands.

Why: lanes launched while main is red build now and open their pull requests once main is green
([that decision](2026-12-05-lanes-launched-while-main-is-red-build-now.md)), so a red main is no reason to keep these
two idle.

Rejected: "standing-authority only" and "agent-loop only" each leave a goal idle with nothing blocking it. "Neither
until main is green" idles both for as long as the repair takes.

Reverse: pause a lane and record what it waits for in its plan, with a new decision.

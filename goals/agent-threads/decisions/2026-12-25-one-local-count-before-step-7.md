---
type: Decision
title: "One count runs on the workstation before my store starts sending"
date: 2026-12-25
state: answered
chose: benjamin
asked: dialog
options:
  - "Allow this one count"
  - "Wait until I lift the order"
recommended: "Allow this one count"
answer: "Allow this one count"
decides: goals/agent-threads#7
---

# One count runs on the workstation before my store starts sending

**Question.** I ordered every session to leave its checks to CI, because the workstation is short of compute. One count
can't run there: it reads the session files, and they exist only on my machines. It says how many threads a new safety
rule would send to me for sorting. May it run on the workstation while my order stands?

**Answer.** I chose to allow this one count; the agent recommended the same.

**What it is.** One read-only command, run alone, when step 7 of the [plan](../PLAN.md) is the next step, so after steps
4 and 5. It reports numbers only, with no names or text, and changes nothing.

**The rule it counts.** T3 Code starts threads for an agent, and some are matched to their starter by the words it gave
them. If a session of another owner gave the same words earlier, at any time, the match is in doubt and the thread goes
to sort.

**What stays.** My order holds for everything else: checks, tests, type checks and builds are left to CI. The answer
covers one run of the count.

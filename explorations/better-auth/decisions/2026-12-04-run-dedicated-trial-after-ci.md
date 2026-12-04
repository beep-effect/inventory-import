---
type: Decision
title: "Run the dedicated access trial after hosted checks pass"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Run trial"
  - "Defer trial"
  - "End adoption evaluation"
recommended: "Run trial"
answer: "Run trial"
decides: goals/auth-provider-foundations#6
---

# Run the dedicated access trial after hosted checks pass

I chose the recommended option. Once hosted CI and Preview pass on the same commit, the agent will run the two-Worker trial. It must show what happens to an open Prairie review after removal and whether Dana can still work through the separate Northline session.

I will decide on broader adoption after reviewing those results, delivery and redemption in the controlled inbox, and teardown evidence. The PR stays in draft until that decision. The access trial uses the existing preview subscription under the [metered access decision](2026-12-04-allow-metered-access-trial.md). The inbox trial follows the [agreed order](2026-12-04-test-access-before-email.md).

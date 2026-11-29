---
type: Decision
title: "A branch open before the freeze moves its entries when it next meets main"
date: 2026-11-29
state: answered
reversal: "Add a list of excepted pull requests to the freeze law."
---

Question: the freeze refuses an edit to the eight old logs, and 9 pull requests were open on 2026-11-29, some
appending to `explorations/ideal-architecture/DECISIONS.md`. What happens to a branch opened before the freeze?

Answer: the freeze is hard from the day it merges. `bun run beep decisions move` cuts a branch's own added entries
out of the old log into `decisions/` files, word for word; the branch runs it when it next merges `main`. "I chose;
the agent recommended the same."

Rationale: one rule for everyone, and the conflict the branch would have had is its last. Rejected: a grace list of
open pull requests (they keep conflicting with each other in the old log), and waiting for a moment when no open
pull request touches a log (with several sessions running, it may not come).

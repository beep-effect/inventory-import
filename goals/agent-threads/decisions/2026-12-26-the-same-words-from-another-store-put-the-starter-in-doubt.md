---
type: Decision
title: "The same words from another store put the starter in doubt"
date: 2026-12-26
state: answered
chose: orchestrator
asked: delegated
options:
  - "Wait until T3 Code's own list settles the starter"
  - "Send to sort where another store's thread gave the same words earlier"
recommended: "Send to sort where another store's thread gave the same words earlier"
answer: "Send to sort where another store's thread gave the same words earlier"
decides: goals/agent-threads#7
governs:
  - packages/tooling/tool/agent-record/src/SameWords.rules.ts
---

# The same words from another store put the starter in doubt

**Question.** Some threads that T3 Code started are matched to their starter only by the words it gave them. The
[plan](../PLAN.md) lets none of them into a store until one of two rules holds. Either the thread waits for T3 Code's own
list, which step 8 reads, or it goes to sort when a thread kept in another store gave the same words earlier, at any
time. Which one?

**Answer.** The second. The agent chose it on the numbers of the
[one count Benjamin allowed](2026-12-25-one-local-count-before-step-7.md), as the plan says. He has not confirmed it yet.

**Rationale.** 674 sessions follow a starter by its words alone. For none of them did a thread of another store give the
same words earlier, so this rule sends no thread to sort today and guards against one that comes later. Waiting would
have held back 85 threads that nothing speaks against. Both rules only ever hold a thread back.

**What follows.** `agents owners` and `agents capture` place the threads by this rule, and `agents owners` prints how many
starters are in doubt. Step 8 can still replace a match by words with what T3 Code's list says.

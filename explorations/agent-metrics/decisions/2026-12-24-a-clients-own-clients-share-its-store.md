---
type: Decision
title: "A client's own clients share its store until one is given its own"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-threads#2
options:
  - "One store for that client"
  - "One for each of its clients"
recommended: "One store for that client"
answer: "One store for that client"
---

# A client's own clients share its store until one is given its own

**Question.** A client can have clients of its own, with a folder for each in one repository. Do they share one store?

**Answer.** I chose; the agent recommended the same. They share the store of the client whose repository it is. One of
them can be given a store of its own later, and its threads move there. The labels above are reworded, because the ones I
was shown named the client.

**Rationale.** A store and a key for each folder would leave most of them empty today.

**Rejected.** One store for each (the strictest separation, and many keys to keep for almost no threads).

**What follows for the rule.** The list can place a folder inside a client's repository with another owner, so the longest
matching folder decides.

---
type: Decision
title: "A thread found in the wrong store is moved: copied, proven, then erased where it was"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
decides: goals/agent-threads#10
options:
  - "Move them to the client stores"
  - "Erase them now, send later"
  - "Leave them where they are"
recommended: "Move them to the client stores"
answer: "Move them to the client stores"
---

# A thread found in the wrong store is moved: copied, proven, then erased where it was

**Question.** The record collected by repository before the client rule existed. What happens to a thread that it already
holds and that now belongs to another store?

**Answer.** I chose; the agent recommended the same. Once the right store works, the thread is copied there, the copy is
opened and compared, and only then is it erased where it was. The originals on the machine are not touched. A later thread
in this repository that opens a client's files goes to that client's store too.

The labels are shortened, because the ones I was shown gave a count.

**Rationale.** The client rule has no exception for what was collected before it, and no moment may leave a thread without
a copy off the machine.

**Rejected.** Erasing first and sending later (one copy only until the new store exists). Leaving them (they would be read
by the first learning pass).

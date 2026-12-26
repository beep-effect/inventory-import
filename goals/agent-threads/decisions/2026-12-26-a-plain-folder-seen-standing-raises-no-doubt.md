---
type: Decision
title: "A plain folder seen standing raises no doubt once it is gone"
date: 2026-12-26
state: answered
chose: orchestrator
asked: delegated
options:
  - "Go on where an earlier run saw that the folder was nobody's"
  - "Send the thread to sort"
recommended: "Go on where an earlier run saw that the folder was nobody's"
answer: "Go on where an earlier run saw that the folder was nobody's"
decides: goals/agent-threads#7
governs:
  - packages/tooling/tool/agent-record/src/FolderOwners.task.ts
  - packages/tooling/tool/agent-record/src/Learnt.schema.ts
---

# A plain folder seen standing raises no doubt once it is gone

**Question.** A thread that used a folder that is gone goes to sort, because the folder could have been a client's. Agents use
scratch folders all day and delete them. Does such a thread go to sort as well?

**Answer.** Not where an earlier run saw the folder standing with no repository around it and no owner. The orchestrator
settled this after a review, and Benjamin has not confirmed it yet.

**Rationale.** A captured thread stopped for good once its scratch folder was deleted. `learnt.json` already remembers what
repositories were, and this extends it to folders that are none.

**What follows.** Three limits hold. A folder that no run saw still sends the thread to sort. One that could not be read is never
remembered this way. One that is later seen in a repository, or with an owner, never goes back. `/tmp` as a whole is not
taken for nobody's.

---
type: Decision
title: "A plain folder seen standing raises no doubt once it is gone"
date: 2026-12-26
state: answered
chose: orchestrator
asked: delegated
options:
  - "Go on for what a run had read of that session by then"
  - "Go on for every session, once a run saw that the folder was nobody's"
  - "Send the thread to sort"
recommended: "Go on for what a run had read of that session by then"
answer: "Go on for what a run had read of that session by then"
decides: goals/agent-threads#7
governs:
  - packages/tooling/tool/agent-record/src/FolderOwners.task.ts
  - packages/tooling/tool/agent-record/src/Learnt.schema.ts
  - packages/tooling/tool/agent-record/src/ThreadSigns.rules.ts
---

# A plain folder seen standing raises no doubt once it is gone

**Question.** A thread that used a folder that is gone goes to sort, because the folder could have been a client's.
Agents use scratch folders all day and delete them. Does such a thread go to sort as well?

**Answer.** Not for a path that a run had already read of that session while the path stood, with no repository around
it and no owner. The orchestrator settled this after a review, and Benjamin has not confirmed it yet.

**Rationale.** A captured thread stopped for good once its scratch folder was deleted. A first form remembered the
folder for every session. A second review then showed that it hid a client: their repository was cloned to the same path
later, used by another session and deleted, all between two runs. What a run remembers may add a client's sign or a
doubt. It never takes a doubt away from something that no run judged while it stood.

**What follows.** The mark is kept with the session's own paths. It counts for no other session, and not for a path that
the same session uses later. Only what stood itself gets it: a file that was missing while the folder around it stood
does not, because something can have stood there before. A path that no run saw standing still sends the thread to sort.
One that could not be read is never remembered this way. One that is later seen in a repository, or with an owner, loses
the mark. One limit stays: a session used a path that was read as plain, the folder was swapped for a client's, and the
same session used that path again before the next run. That raises no doubt, and the README of the package says so.

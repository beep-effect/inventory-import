---
type: Decision
title: "A verdict on a session stays until the list names the place"
date: 2026-12-26
state: answered
chose: orchestrator
asked: delegated
options:
  - "It stays until a line of the list names the place"
  - "The same, but nobody's folder that still stands unchanged is judged again"
  - "Each run judges by the folders of today"
recommended: "The same, but nobody's folder that still stands unchanged is judged again"
answer: "It stays until a line of the list names the place"
decides: goals/agent-threads#7
governs:
  - packages/tooling/tool/agent-record/src/HeldVerdicts.rules.ts
  - packages/tooling/tool/agent-record/src/LearntSessions.rules.ts
  - packages/tooling/tool/agent-record/src/PrivateSigns.rules.ts
---

# A verdict on a session stays until the list names the place

**Question.** A run found that a session used a client's folder, nobody's, or one that could not be read or was gone. A
later run finds something else at the same path. May the session become Benjamin's by that?

**Answer.** No. What a run judged of a session and a path stays, and only a line of the list of owners that names that
place lifts it. The orchestrator chose this and refused the exception below. Benjamin has not confirmed it yet.

**Rationale.** Four reviews of the capture each found a new way for a client's session to get out, and all were of one
kind: the folders looked different later. A session held back can be let in by one line of the list. One let out cannot
be taken back.

The refused exception was for a folder that was only nobody's, with no repository or no remote. It would have been
judged again where the path leads to the same place and the very same folder stands there, by its device, number and
time of creation. Its one wrong case is a folder of loose client files, emptied and then used for a clone of Benjamin's.

**What follows.** A changed rule in the code does not lift a verdict either. The first session of a new project that has
no remote and is on no list stays held when the remote comes, and later sessions of that project are his. `agents
owners` counts the sessions that only nobody's folder holds and names those folders on this machine. After the first
real run that count goes to the orchestrator. If it is large, Benjamin is asked about the exception with the number.
`--learn-anew` is no way to lift one verdict, because it forgets the signs of every client at once.

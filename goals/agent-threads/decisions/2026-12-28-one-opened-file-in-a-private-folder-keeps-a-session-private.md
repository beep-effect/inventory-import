---
type: Decision
title: "One opened file in a private folder keeps a session private"
date: 2026-12-28
state: answered
chose: benjamin
asked: dialog
options:
  - "Private store"
  - "Your own store"
recommended: "Private store"
answer: "Private store"
decides: goals/agent-threads#7
governs:
  - packages/foundation/modeling/agent-record-model/src/Placement.schema.ts
  - packages/tooling/tool/agent-record/src/ThreadSigns.rules.ts
---

# One opened file in a private folder keeps a session private

**Question.** When a session ran in my ordinary folders and only opened a file in a folder I listed as private, which
store should it go to?

**Answer.** I chose the private store; the agent recommended the same.

**Rationale.** One opened file is enough, as
[one line that ran there](2026-12-27-one-line-in-a-private-folder-keeps-a-session-private.md) already is. What the
session read from the private folder stays out of the readable store. The cost is that corrections I gave in such a
session are not learnt from.

**What follows.** The orchestrator settled the details, and Benjamin was not asked about them:

- "Opened" is read as it is for a client's file: links are resolved, the longest listed folder wins, a clone counts by
  its remote where the private entry names one, and the copies, forks and sub-agents of a thread count with it.
- A client's file still decides before this.
- `agents owners` counts the sessions that are private only because of an opened file.

One case is not covered, and the README names it: a tool was given something that may be a private folder and cannot be
resolved, such as a wildcard. For a client's folder that holds a session back. For a private one it does nothing.

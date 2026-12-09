---
type: Decision
title: "The lane removes the three cache lines from the primary clone's .env"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Lane removes them"
  - "I'll remove them myself"
  - "Keep them"
recommended: "Lane removes them"
answer: "Lane removes them"
decides: goals/turbo-remote-cache#7
---

Question: once the cache commands are on `main`, the three cache lines in the `.env` of Benjamin's working copy on
DankStation are redundant. That copy is his, and agents do not edit it. Who removes the lines?

Answer: the lane does, after its pull request for the commands has merged. It removes `TURBO_API`, `TURBO_TEAM` and
`TURBO_TOKEN` from that `.env` and nothing else, and touches no other file of that copy. The orchestrating session
asked Benjamin in its dialog and passed his answer to the lane.

Rationale: that the lines go was [decided before](2026-12-05-the-primary-clones-env-loses-its-cache-lines.md); this
settles whose hand does it. With the lane doing it, no dead configuration and no raw token are left waiting on him.
Rejected: Benjamin removing them himself, and keeping them.

Reverse: write the three lines back with the token as an `op://` reference; a checkout's `.env` still wins over the
machine's file.

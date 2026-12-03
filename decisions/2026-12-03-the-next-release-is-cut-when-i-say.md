---
type: Decision
title: "The next release is cut when I say, with no date and no trigger"
date: 2026-12-03
state: answered
---

**Question:** I chose not to cut a release to production yet
([decision](2026-12-03-no-release-to-production-yet.md)). When is the next one cut, so the plan can say it?

**Answer:** when I say. I chose; the agent recommended the same (by dialog, 2026-12-03).

- No date and no trigger is written. The release stays mine, after Always Use HTTPS and production's model key.
- No agent prepares or proposes a release until I ask.
- Rejected: an agent preparing the release branch and tag once those two are done; waiting for the uptake goal's
  move 3 to close and releasing it whole.
- Reverse: I ask, and a release is `bun run beep release minor` and the one push it prints (`docs/releasing.md`).

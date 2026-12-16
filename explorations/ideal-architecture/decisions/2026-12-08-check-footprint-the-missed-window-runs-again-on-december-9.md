---
type: Decision
title: "The workstation's closing measurement, missed on December 6, runs on December 9, 1 to 4 a.m. Central"
date: 2026-12-08
state: answered
chose: benjamin
asked: dialog
options:
  - "Same window tonight"
  - "Run now, load noted"
  - "Record them as missed"
recommended: "Same window tonight"
answer: "Same window tonight"
decides: goals/check-footprint#13
---

The December 6 window passed without running: the task that was to run it started at 12:22 UTC, after the window
had closed. At that hour the host was busy, with a load of 17 and 40 GiB of its 47 GiB of swap in use.

I chose to run the same plan in the same hours, 1 to 4 a.m. Central on December 9 (07:00 to 10:00 UTC), with the
same isolated fixtures, cases and cutoff. The agent recommended the same. A case not reached by 4 a.m. stays owed
and is said so.

Turned down:

- **Run now, load noted.** It measures while other sessions load the host, so a timing or memory line could fail
  for reasons other than the change.
- **Record them as missed.** It closes the goal without the workstation's own numbers.

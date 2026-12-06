---
type: Decision
title: "The leftovers check passes over a process it cannot read only when that process cannot be using the repository"
date: 2026-12-05
state: superseded
chose: benjamin
asked: dialog
options:
  - "Teach the tool, later"
  - "Run it as root once"
  - "Leave them"
recommended: "Teach the tool, later"
answer: "Teach the tool, later"
decides: goals/check-footprint#2
superseded_by:
  - "explorations/ideal-architecture/decisions/2026-12-05-check-footprint-leftovers-pass-over-what-refuses-while-no-hook-runs"
---

I chose that `bun run beep ci leftovers --remove` learns which processes it may pass over when it cannot read what
they have open, in a small pull request of its own, and that it then runs again. The agent recommended the same.

Its first run in `main` removed nothing. Reading the working folder of process 1, which runs as root, was refused, so
the tool could not show for every process that none had a leftover open, and it kept all of them as it should: two
of the old hook's folders in the temporary folder (2.9 GB together) and 23 `refs/beep/pre-push` refs.

A process run by another user, or process 1, cannot be working in a clone this user's hook made in a folder only
this user can write, so a refusal to read one of them does not stand in the way of a removal. A refusal for a
process of this user still keeps everything, as now. Nothing is removed by hand meanwhile.

Turned down: running the tool once as root, which would remove the leftovers through a YubiKey touch and leave the
check unchanged; and leaving them, where the temporary folder clears at a reboot and the refs stay.

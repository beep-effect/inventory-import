---
type: Decision
title: "Plans and generated pages merge through a driver of our own, and the census counts through it"
date: 2026-12-03
state: answered
reversal: "Drop the .gitattributes lines and the driver; the census replays merges as plain git again."
---

Question: step 7's count after `eece0638` failed, 1 of 50 (`c05870b4`): two ci-speed lanes each set the status cell
of one row of `goals/ci-speed/PLAN.md`, rows 15 and 16. Both edits are ones the plan law allows, but git takes a
change to two adjacent lines as one conflict. The 150 merges after the window add 9 more: adjacent status cells, two
rows added at the same end of a table or list, the generated `docs/commands.md` changed on both sides, a package's
`turbo.json`, and stacked drizzle lanes
([the count](../../../goals/merge-conflicts/history/2026-12-03-census-after-eece0638.md)). How should step 7 be
settled?

Answer: a merge driver, then the count again. "I chose; the agent recommended the same."

- `bun run beep conflicts merge` is a git merge driver, named in `.gitattributes`:
  - for `goals/*/PLAN.md`, a table is merged row by row, each row known by its step number. A status cell changed on
    one side is taken, and rows both sides add at the same end are both kept. The prose around the tables is merged
    as git merges it.
  - for the generated pages (`docs/commands.md`, `docs/map.md`), the page is never merged as text. It is written
    again by its own command (`beep docs commands --write`, `beep docs map --write`).
- A clone registers the driver once, in its git configuration, through a command; it is written down where a clone is
  set up.
- The census counts through the driver, so the count reads what a merge in a registered clone would do.
- `turbo.json` and stacked lanes of one goal are left out: the driver does not touch them, and the count says so.

A rule of the driver that changes what a plan means is asked of Benjamin before it is built.

Rationale: the one-word status and the plan law took prose and counts out of the cells, but not the adjacency of two
cells a line apart. No law on a single branch can see it; only the merge sees both sides. Rejected: the acceptance
read as a bound such as one in 50, the goal closed with adjacency left as the rest, and a count again with nothing
changed (the next goal with parallel lanes conflicts the same way).

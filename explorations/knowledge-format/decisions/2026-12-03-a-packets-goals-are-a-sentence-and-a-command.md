---
type: Decision
title: "A packet's goals are printed by a command; its hand-written `goals:` list and Goals table go"
date: 2026-12-03
state: answered
reversal: "Generate the Goals table into the README with a command and hold it current in the check, as docs/commands.md is."
---

Question: what does a reader on GitHub see in place of a packet's hand-written `goals:` list and Goals table, now that the far end of a link is printed and not written ([decision](2026-12-03-a-link-is-written-once-at-the-end-that-asserts-it.md))? `explorations/ideal-architecture/README.md`'s table has 21 rows while 31 goals name the packet, and three rows say `active` where the SPEC says `done` ([report 06](../research/06-the-adhd-run.md)).

Answer: a sentence and a command. `goals:` and the table go. The packet's README keeps one fixed sentence giving `bun run beep docs links <packet>` and an `rg` line over `goals/*/SPEC.md` that lists the same goals. First, each row's "Opened from" fact moves onto that goal's SPEC as a link, by a command that refuses a row it cannot place. "I chose; the agent recommended the same."

This amends ideal-architecture's "goals without a brief" (2026-11-29), which has a packet's `goals:` list every goal and its README say which came from a brief: which brief, decision or request opened a goal is said on the goal.

Rationale: the list is the far end of each goal's `from:`, written by hand in a file every new goal edits, and it has drifted; the scheme already keeps no committed index of decisions and prints them with a command. Rejected: a generated table held current (clickable on GitHub, and two goals opened in parallel conflict in one block); deciding inside the goal.

Until the step that does this lands, the scheme of `explorations/README.md` stands as written, and a new goal is still added to its packet's `goals:`.

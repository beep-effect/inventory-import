---
type: Decision
title: "A second import that adds nothing is seen in Review"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Review counts
  - Confirm may import nothing
recommended: Review counts
answer: Review counts
decides: goals/drizzle#16
---

I chose; the agent recommended the same.

The closing reader imported the messy sample (155 items), took it back (none left) and imported it again (155 back,
as a take-back allows). A further import of the same file showed Review "Already there 155, Ready 0" with Confirm
disabled, so no Result page appears for an import that adds nothing.

Review counts as "a second import adds nothing, seen on screen": it says so, counted from what is stored, and there is
nothing to confirm. The acceptance line now reads in the order it is walked: the import, a second import that adds
nothing, then the take-back. Nothing on screen changes and no data changes. Enabling Confirm with nothing ready,
so that a Result reads "Imported 0, Already there 155", was not chosen.

---
type: Decision
title: "Move 3: what the confirm's handler waits for (catalog-16)"
date: 2026-11-29
state: answered
---

| Asked | Options (recommended first) | Answer |
| --- | --- | --- |
| The brief leaves unwritten how Confirm's `/api/v1` handler knows `DraftRows` has every change before it builds the plan. It runs on the site's Worker, so it holds no receipt for another person's last act, and a group act commits to two streams. How does it wait? | It reads the import's last change from the `Import` aggregate and waits until `DraftRows`' stored place reaches it, bounded by the library's 10 s, after which the screen says "still saving"; a query declared `waitsFor: [DraftRows]`, asked `atLeast` with the receipt the screen holds for its own last act; the handler in the model's Worker, waiting with `caughtUp` | "Wait for place = last change" |

I chose; the agent recommended the same. The handler reads the import's last change, then reads `DraftRows`' place
until it reaches that change, and only then reads the rows and builds the plan. `DraftRows`' place passes a group act's
change only once both its events are in (catalog-09), so a last change that is a group act needs no rule of its own.
Past the bound the press is answered "still saving", never as a confirm (the brief's rabbit hole, "The confirm's
handler"). Rejected: a wait on the screen's own receipt, which misses a colleague's later act and a group's second
stream; the handler in the model's Worker, which reverses Q2. Reverse: a new decision by him.

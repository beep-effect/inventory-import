---
type: Decision
title: "Step 9: family B stays out of the lock"
date: 2026-12-03
state: answered
---

**Question:** Family B (the Row state's `under` as `LevelState`) fails its proofs (#700): the prover walks rows no
import reaches, a decided row of change 0 and a level of change 0 with texts, and the old rules were proved over
them. Making it pass needs two new rules in the lock: a decided row's change is 1 or more, and the level under it
is `noLevel`, `letGo` or one from change 1. What happens to B?

**Answer (Benjamin, 2026-12-03, by dialog with the orchestrator):** "Keep B out (Recommended)". I chose to keep B out; the agent
recommended the same.

**What follows:** B's census lines (101, 117, 126, 161) stay kept with the reason #700 writes. `LevelState` stays in
the code, unused. No new lock bodies; the stored data is untouched.

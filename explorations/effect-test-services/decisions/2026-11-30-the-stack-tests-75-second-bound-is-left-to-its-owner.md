---
type: Decision
title: "The stack test's 75-second bound is left to its owner"
date: 2026-11-30
state: answered
reversal: "Raise the bound at apps/inventory/test/stack/Stack.slow.test.ts (`waited <= 75_000`) to 90 000 ms, with a comment that says a close took about 83 seconds under load on 2026-11-30."
---

Question: `apps/inventory/test/stack/Stack.slow.test.ts` asserts that a watch closes within 75 seconds of a
sign-out (`waited <= 75_000`). In one of seven forced full checks made on main at `423fe535` on a loaded machine
(load average 30 to 50) the close took about 83 seconds and the test failed; in the other runs read it took 70 to
72. The bound is from 2026-11-27 (commit `b7ca56c0`), not from `goals/test-services`. Is it left as it is, widened
to 90 seconds, or decided later?

I chose to leave it and tell its owner; the agent recommended the same (dialog, 2026-11-30). Nothing is changed by
`goals/test-services`. The orchestrator has the note. The full check can fail on this test again when the machine
is loaded; the budget is the stack test's owner's to set.

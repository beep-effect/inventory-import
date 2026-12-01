---
type: Decision
title: "The 50,000-row confirm test gets 240 s, and the test database gives the event loop a turn before a late statement"
date: 2026-12-01
state: answered
---

**Decision:** `WriteLimits.slow.test.ts`'s confirm of a file of 50,000 rows failed on about one CI run in five that
night: on `main` (df3ca487), on fa0f6d73 and 879811c6, twice on #597, and on #589 and #596. It failed in two ways, a
`TestTimeoutError` at its 120 s limit and a D1 "fetch failed / SocketError: other side closed". Should its limit rise,
should it run on its own, or should the failures be lived with? What stops the socket error?

**Answer:** Both causes are fixed, and the 50,000 rows stay.

- **The socket error.** The test database (`D1Test`, which only tests import) gives Node's event loop one turn before a
  statement that comes a second or more after the one before it.
- **The time limit.** The 50,000-row confirm alone gets 240 s, with what was measured written beside it. The shared
  slow limit stays at 120 s.

Benjamin delegated the night's decisions to the orchestrator. The orchestrator chose both, as the agent recommended.

**Why:**

- **The socket error is a race in the local test database, not D1 dropping a long batch.**
  - Miniflare lets an idle socket to workerd go after one second, by a timer (`keepAliveTimeout: 1e3`), so that it never
    reuses one workerd has closed. Workerd closes an idle socket after 15 s.
  - The review of 50,000 rows holds Node's event loop for seconds at a time, which keeps that timer from running. On a
    loaded runner a hold reaches 15 s, and the next statement goes out on a closed socket.
  - Measured on the test database: with the loop held 13, 14 and 14.5 s, the next statement was answered. Held 15 and
    16 s, it failed with "other side closed". With one turn first, holds of 16, 20, 25 and 16 s all reconnected.
  - All three socket failures came at 52.4 to 53.2 s into the test, in the read of the stored decisions just after the
    review.
- **The timeouts come from runner speed, not from a slower confirm.**
  - In 41 passing CI runs that day the test took 59 to 119 s. The two timeouts came at 121.1 and 122.6 s.
  - There is no trend across the day: `main`'s runs, in order, took 59, 81, 78, 65, 95, 119 and 111 s.
  - The whole file runs faster or slower together. The same tests took 12.5, 13.6, 18.7 and 59 s on one run, and
    26.4, 29.1, 36.2 and 119 s on another.
  - Alone, on 64 cores, the test takes 56 to 59 s, and the turn does not change that (54 s).
  - 240 s is twice the slowest pass.

**Not chosen:**

- **Keeping 120 s, with the test in a vitest project of its own** that runs after the other slow files without load
  beside it. It costs the slow job two to four minutes. It is the way back if Benjamin would rather keep 120 s.
- **Keeping 120 s and living with the timeouts:** about one run in twenty.

**Left open:** the review of a file of 50,000 rows holds Node's event loop for up to 6.5 s here, and longer on a
loaded runner. That is a separate question for later, not answered here.

**Where:** `packages/drivers/d1/src/D1.test-layer.ts` (`turnAfterIdle`, as the layer's `Statement.CurrentTransformer`)
and `apps/inventory/test/server/WriteLimits.slow.test.ts` (the confirm's limit).

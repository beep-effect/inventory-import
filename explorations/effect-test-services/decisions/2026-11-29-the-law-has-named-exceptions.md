---
type: Decision
title: "The law for real waits has named exceptions, each with its reason; vi's fake timers only where a library reads the real clock"
date: 2026-11-29
state: answered
reversal: "Delete the exceptions list and move or delete each place it names; or keep those places in the ledger and take 'empty ledger' out of the goal's acceptance."
governs:
  - packages/client/test/TestWorld.fixture.ts
---

Question: a re-check of the inventory found the ledger cannot reach zero as first decided. Besides the registry's
idle sweep, `Atom.swr` and `Atom.debounce` in Effect, a vendored one-timer and Better Auth read the real clock, and
a few waits are deliberate (`PrSession.test.ts` sleeps on the live clock to prove a point; `Retries.slow.test.ts`
tests the retry itself). About nine places, moved by no row. What happens to them?

Answer: the law carries a short exceptions list, as the scripts law does: each entry a file, and the library that
reads the real clock there or why the wait is the point. vi's fake timers are used only where a library reads the
real clock, which widens "only for the idle sweep". Each exception is Benjamin's to give: the places are listed for
him in pull request 4, and none is added without his word. The ledger still reaches zero and the `realTime` retries
still come out. "I chose; the agent recommended the same."

Rationale: the exceptions are few, each has a cause outside our code, and a named reason is read by the next person
where a ledger line is not. Rejected: moving every one with no exceptions (`Atom.swr`'s freshness cannot follow
`TestClock` without patching Effect); leaving them in the ledger for good.

Supersedes [vi's fake timers only for the idle sweep](2026-11-29-vi-timers-for-the-idle-sweep-only.md) in its scope
of vi's fake timers; the rest of that answer stands.

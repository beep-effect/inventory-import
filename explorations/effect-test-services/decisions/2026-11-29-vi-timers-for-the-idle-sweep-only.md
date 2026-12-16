---
type: Decision
title: "TestClock wherever our code reads Clock; vi's fake timers only for tests that cross the registry's idle sweep"
date: 2026-11-29
state: answered
reversal: "Amend engineering.md to allow vi's fake timers in any atom test, or to allow a short real wait across the sweep with the realTime retries kept for those packages."
governs:
  - packages/client/test/TestWorld.fixture.ts
---

Question: the atom registry's idle sweep runs on `setTimeout` and `Date.now` inside Effect
(`effect/reactivity/AtomRegistry.ts`), so `TestClock` cannot move it. What do tests that cross the sweep use?

Answer: `TestClock` wherever our own code reads `Clock`. vi's fake timers only in the tests that cross the sweep, as
`packages/catalog/web/test/SessionAsked.test.ts` does. No test sleeps for real, and the `realTime` retries come out
in the change that moves the last one. "I chose; the agent recommended the same."

Rationale: each wait then rests on the page's own steps, and the retries, which hide faults, can end as the
2026-11-22 decision asked. Rejected: vi's fake timers for every atom test (one tool, but the client's own
`DateTime.nowUnsafe` reads stay and the standard is weakened); TestClock only (the sweep's tests keep a real wait and
the retries never come out).

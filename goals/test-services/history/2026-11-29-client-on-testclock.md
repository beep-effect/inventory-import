---
type: History
title: "Pull request 2, the client on TestClock: each row, done or left"
description: What pull request 2's status cell would say beyond its word, row by row, kept here since the cell is one word.
from: goals/test-services
---

# The client on TestClock, 2026-11-29

Pull request 2's status cell in [PLAN.md](../PLAN.md) is `doing` until its pull request merges. Row by row (ids of
[research 02](../../../explorations/effect-test-services/research/02-testclock-inventory.md)):

- TC-25: done. A read's start, a given answer's age and the time it was given come from the API runtime's `Clock`
  (`DateTime.now`; the writer through `apiNow`). Covered by `Seed.atoms.test.ts`, "a request that started before the
  write was sent" and "given a while before it is first shown".
- TC-28: done in source, no test yet. `lastAnswered` is stamped with `apiNow(registry)`
  (`packages/catalog/web/src/ReviewDraft.atoms.ts:211`), so it and `request.at` come from one clock. No catalog test
  gives the API runtime a test clock until TC-10 in pull request 3, so putting `DateTime.nowUnsafe()` back fails
  nothing today; TC-13 there covers it.
- TC-26: done. `keepFor`'s five minutes run on the API runtime, covered by the `fiveMinutesPass` tests of
  `Model.atoms.test.ts` ("closed when its five minutes run out" and "ends when its five minutes run out" fail with two
  seconds less). `later` now forks on the API runtime too, and no test tells it from main's form: a live
  `Effect.sleep` of zero is `Effect.yieldNow` (`effect/src/internal/effect.ts:6392`), so main's `later` already read no
  clock. With main's form put back, `Seed`, `Optimistic`, `SignOut` and `Model` all passed, the wall clock faked too.
- TC-4: done. `Connection.atoms.test.ts` on `registryOnTestClock` and `TestClock.adjust`.
- TC-5: done. `withJumps` and vi's `shouldAdvanceTime` are gone; `fiveMinutesPass` adjusts the test's clock.
- TC-6: done. A resend is an adjust of 480 ms (400 ms and a fifth for the jitter).
- TC-7: done. `Seed.atoms.test.ts` is `it.effect` throughout; the three request times are `yield* DateTime.now`.
- TC-9: done. `SignOut`, `Optimistic`, `Member`, `Paging`, `Answer` and `SignedIn` on the test's clock.
- TC-31: done, for all nine files that build `InMemory.make()`: the seven the row named, `MySteps.api.test.ts` and
  `ImportReview.api.test.ts`, through one helper, `memoryOnTestClock` in `packages/catalog/domain/test/memory.ts`
  (an input of the mutants tasks); `Model.atoms.test.ts` has its own.
- `until` (the 10 ms poll on a `Schedule`): done; `found` looks once after the clock has moved.
- `withJumps`: done, with TC-5.
- The judge's 5 ms (`Counting.fixture.ts`): done; `answersAfter`, on the host runtime's test clock.

The tests that cross a library's wall clock (the registry's idle sweep, `Atom.swr`'s freshness) fake it with vi for
their own run, as the decision on vi's fake timers says: `libraryClockFaked` and `libraryTimePasses` in
`packages/client/test/TestWorld.fixture.ts`. No client test file this pull request touched sleeps for real; each of
their lines is off `ledgers/waits.json`.

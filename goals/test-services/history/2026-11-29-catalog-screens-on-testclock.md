---
type: History
title: "Pull request 3, the catalog's screens on TestClock: each row, done or left"
description: What pull request 3's status cell would say beyond its word, row by row, kept here since the cell is one word.
from: goals/test-services
---

# The catalog's screens on TestClock, 2026-11-29

Pull request 3's status cell in [PLAN.md](../PLAN.md) is `doing` until its pull request merges. Row by row (ids of
[research 02](../../../explorations/effect-test-services/research/02-testclock-inventory.md)):

- TC-10: done. `registryStart` in `packages/catalog/web/test/support/catalog.ts` has a `time`; with it, the atoms' API
  runtime, the calls `configureCatalog` binds and `catalogRuntime()` all read the test's clock, and
  `registryOnTestClock` is the Effect form, which ends its runtimes with the test. A caller that gives no time runs
  the code it ran before. The client's fixture is reached as `@inventory/client/TestWorld`.
- TC-27: already done on `main`; the claim's sleep runs on `catalogRuntime()`, so it follows the test's clock now.
- TC-29: done. `Notices.atoms.ts` stamps and bounds with `apiNow(registry)`. Held by `TabRows.test.ts`, "bounded, by
  how many and by age": the clock is set to 31 January 2000, the stored `at` is asserted exactly, and a record sits
  one millisecond on each side of the thirty days.
- TC-30: done. `progressWith` in `packages/review/src/SavedProgress.hook.ts` takes `now` from its caller, as the row
  asks; the catalog passes `apiNow`, the hook reads the browser runtime's `Clock`.
- `TableAssistant.screen.tsx`: its one read moved to `apiNow(registry)`, with no React state hook.
- TC-28 (left without a test by pull request 2): done. `ReviewDraft.test.ts`, "does not ask twice when Confirm…" and
  its companion: three reads, not two, with `DateTime.nowUnsafe()` put back in `lastAnswered`.
- TC-11: done. `ReviewDraft.test.ts`: the second try of a save is an adjust of 480 ms; 300 ms fails it.
- TC-12: done. `TabRows.test.ts`: the claim's 500 ms is an adjust.
- TC-13: done, all fourteen files and `SessionAsked.test.ts`. The three stand-in servers that slept answer on the
  test's clock. `ItemEditor`'s `afterIdle`, `DraftRegion`'s 300 ms and `SessionAsked`'s sweep cross the registry's
  idle sweep, a library's wall clock, on vi's fake timers (`libraryClockFaked`), each naming the library line.
  `SessionAsked.test.ts` waits on a signal from its stand-ins, never on a loop that moves the clock.
- TC-16: done, a new file. `UploadRetries.test.ts`: begin, chunk and finish each fail twice and then answer, at
  400 ms and 800 ms; four tries and no fifth; a final refusal is not tried again.

No catalog test file sleeps for real, and each of their lines is off `ledgers/waits.json`. This pull request found no
candidate exception to the law.

Left as they were, and not this goal's: an assistant entry's id is the time of its submission, so two can share one
if the browser's clock goes back (D-12); a kept upload is told from a received one by the browser's time against the
server's (D-18). `ReviewHistory.test.ts` builds its timed registry with the plain `registryFor`, which has no
teardown; only `registryOnTestClock` ends its runtimes with the test.
